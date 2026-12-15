import crypto from 'node:crypto';
import type {
  PasswordResetToken,
  Session,
  User,
  UserExternalLogin,
} from '@prisma/client';
import request from 'supertest';
import { createApp } from '../app';
import type {
  CompletePasswordResetInput,
  CreateExternalLoginInput,
  CreatePasswordResetTokenInput,
  CreateSessionInput,
  CreateUserWithScheduleInput,
  ExternalLoginWithUser,
  IAuthRepository,
  UpdateExternalLoginActivityInput,
  UpdatePasswordAndRotateSessionInput,
  UpdateUserEmailsInput,
} from '../modules/auth/auth.repository';
import type { ActiveSessionRecord, UserWithExternalLogins } from '../modules/auth/auth.types';
import type { IEmailSender } from '../shared/email/email.types';
import { ValidationError } from '../shared/errors/AppError';
import { logger } from '../shared/utils/logger';

class InMemoryAuthRepository implements IAuthRepository {
  users: User[] = [];
  sessions: Session[] = [];
  resetTokens: PasswordResetToken[] = [];
  externalLogins: UserExternalLogin[] = [];
  defaultSchedulesCreatedFor: string[] = [];

  private attachExternalLogins(user: User): UserWithExternalLogins {
    return {
      ...user,
      externalLogins: this.externalLogins.filter(
        login => login.userId === user.id && login.provider === 'google',
      ),
    };
  }

  async acquireEmailLocks(): Promise<void> {
    return undefined;
  }

  async findUserByEmail(email: string): Promise<UserWithExternalLogins | null> {
    const user = this.users.find(u => u.email === email);
    return user ? this.attachExternalLogins(user) : null;
  }

  async findUserByLoginEmail(email: string): Promise<UserWithExternalLogins | null> {
    const user = this.users.find(u => u.email === email || u.secondaryEmail === email);
    return user ? this.attachExternalLogins(user) : null;
  }

  async findAllUsersByAnyEmail(email: string): Promise<UserWithExternalLogins[]> {
    return this.users
      .filter(u => u.email === email || u.secondaryEmail === email)
      .map(u => this.attachExternalLogins(u));
  }

  async isEmailTaken(email: string, exceptUserId?: string): Promise<boolean> {
    return this.users.some(
      u => u.id !== exceptUserId && (u.email === email || u.secondaryEmail === email),
    );
  }

  async findUserById(userId: string): Promise<UserWithExternalLogins | null> {
    const user = this.users.find(u => u.id === userId);
    return user ? this.attachExternalLogins(user) : null;
  }

  async createUserWithDefaultSchedule(
    input: CreateUserWithScheduleInput,
  ): Promise<UserWithExternalLogins> {
    const now = new Date();
    const user: User = {
      id: crypto.randomUUID(),
      email: input.email,
      secondaryEmail: input.secondaryEmail ?? null,
      name: input.name,
      passwordHash: input.passwordHash,
      hasPassword: input.hasPassword ?? true,
      rules: 0,
      lastLoginAt: now,
      createdAt: now,
      updatedAt: now,
    };

    this.users.push(user);
    this.defaultSchedulesCreatedFor.push(user.id);
    return this.attachExternalLogins(user);
  }

  async createSession(input: CreateSessionInput): Promise<Session> {
    const session: Session = {
      id: crypto.randomUUID(),
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      createdAt: new Date(),
    };

    this.sessions.push(session);
    return session;
  }

  async findActiveSessionByTokenHash(tokenHash: string): Promise<ActiveSessionRecord | null> {
    const session = this.sessions.find(s => s.tokenHash === tokenHash);

    if (!session || session.expiresAt.getTime() <= Date.now()) return null;

    const user = this.users.find(u => u.id === session.userId);

    if (!user) return null;

    return {
      id: session.id,
      userId: session.userId,
      expiresAt: session.expiresAt,
      user,
    };
  }

  async deleteSessionByTokenHash(tokenHash: string): Promise<void> {
    this.sessions = this.sessions.filter(s => s.tokenHash !== tokenHash);
  }

  async invalidateUnusedResetTokensForUser(userId: string): Promise<void> {
    this.resetTokens = this.resetTokens.filter(t => !(t.userId === userId && t.usedAt === null));
  }

  async createPasswordResetToken(
    input: CreatePasswordResetTokenInput,
  ): Promise<PasswordResetToken> {
    const token: PasswordResetToken = {
      id: crypto.randomUUID(),
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      usedAt: null,
      createdAt: new Date(),
    };

    this.resetTokens.push(token);
    return token;
  }

  async createPasswordResetTokenReplacingUnused(
    input: CreatePasswordResetTokenInput,
  ): Promise<PasswordResetToken> {
    await this.invalidateUnusedResetTokensForUser(input.userId);
    return this.createPasswordResetToken(input);
  }

  async deleteResetTokenByHash(tokenHash: string): Promise<void> {
    this.resetTokens = this.resetTokens.filter(t => t.tokenHash !== tokenHash);
  }

  async findResetTokenByHash(tokenHash: string): Promise<PasswordResetToken | null> {
    return this.resetTokens.find(t => t.tokenHash === tokenHash) ?? null;
  }

  async completePasswordReset(input: CompletePasswordResetInput): Promise<UserWithExternalLogins> {
    const now = new Date();
    const tokenIndex = this.resetTokens.findIndex(
      t => t.id === input.tokenId && t.usedAt === null && t.expiresAt.getTime() > now.getTime(),
    );

    if (tokenIndex === -1)
      throw new ValidationError(
        'Reset token is invalid or has expired.',
        'AUTH_RESET_TOKEN_INVALID',
      );

    this.resetTokens[tokenIndex] = { ...this.resetTokens[tokenIndex], usedAt: now };

    const userIndex = this.users.findIndex(u => u.id === input.userId);
    const updatedUser: User = {
      ...this.users[userIndex],
      passwordHash: input.passwordHash,
      hasPassword: true,
      updatedAt: now,
    };

    this.users[userIndex] = updatedUser;
    this.resetTokens = this.resetTokens.filter(t => !(t.userId === input.userId && t.usedAt === null));
    this.sessions = this.sessions.filter(s => s.userId !== input.userId);

    await this.createSession({
      userId: input.userId,
      tokenHash: input.newSessionTokenHash,
      expiresAt: input.newSessionExpiresAt,
    });

    return this.attachExternalLogins(updatedUser);
  }

  async updateUserName(userId: string, name: string): Promise<UserWithExternalLogins | null> {
    const userIndex = this.users.findIndex(u => u.id === userId);

    if (userIndex === -1) return null;

    const updatedUser: User = {
      ...this.users[userIndex],
      name,
      updatedAt: new Date(),
    };

    this.users[userIndex] = updatedUser;
    return this.attachExternalLogins(updatedUser);
  }

  async updateLastLoginAt(userId: string, loggedInAt: Date): Promise<void> {
    const userIndex = this.users.findIndex(u => u.id === userId);

    if (userIndex === -1) return;

    this.users[userIndex] = {
      ...this.users[userIndex],
      lastLoginAt: loggedInAt,
      updatedAt: loggedInAt,
    };
  }

  async updateUserEmails(input: UpdateUserEmailsInput): Promise<UserWithExternalLogins> {
    const userIndex = this.users.findIndex(u => u.id === input.userId);

    if (userIndex === -1) throw new Error('User not found');

    this.users[userIndex] = {
      ...this.users[userIndex],
      email: input.email,
      secondaryEmail: input.secondaryEmail,
      updatedAt: new Date(),
    };

    return this.attachExternalLogins(this.users[userIndex]);
  }

  async updatePasswordAndRotateSession(
    input: UpdatePasswordAndRotateSessionInput,
  ): Promise<UserWithExternalLogins | null> {
    const userIndex = this.users.findIndex(u => u.id === input.userId);

    if (userIndex === -1) return null;

    const updatedUser: User = {
      ...this.users[userIndex],
      passwordHash: input.passwordHash,
      hasPassword: true,
      updatedAt: new Date(),
    };

    this.users[userIndex] = updatedUser;
    this.sessions = this.sessions.filter(s => s.userId !== input.userId);

    await this.createSession({
      userId: input.userId,
      tokenHash: input.newSessionTokenHash,
      expiresAt: input.newSessionExpiresAt,
    });

    return this.attachExternalLogins(updatedUser);
  }

  async findExternalLoginBySubject(
    provider: string,
    providerUserId: string,
  ): Promise<ExternalLoginWithUser | null> {
    const login = this.externalLogins.find(
      item => item.provider === provider && item.providerUserId === providerUserId,
    );

    if (!login) return null;

    const user = this.users.find(u => u.id === login.userId);

    if (!user) return null;

    return {
      ...login,
      user: this.attachExternalLogins(user),
    };
  }

  async createExternalLogin(input: CreateExternalLoginInput): Promise<UserExternalLogin> {
    const login: UserExternalLogin = {
      id: crypto.randomUUID(),
      userId: input.userId,
      provider: input.provider,
      providerUserId: input.providerUserId,
      email: input.email,
      emailVerified: input.emailVerified,
      linkedAt: new Date(),
      lastLoginAt: input.lastLoginAt ?? null,
    };

    this.externalLogins.push(login);
    return login;
  }

  async updateExternalLoginActivity(
    input: UpdateExternalLoginActivityInput,
  ): Promise<UserExternalLogin> {
    const index = this.externalLogins.findIndex(item => item.id === input.id);

    if (index === -1) throw new Error('External login not found');

    this.externalLogins[index] = {
      ...this.externalLogins[index],
      email: input.email,
      emailVerified: input.emailVerified,
      ...(input.lastLoginAt !== undefined ? { lastLoginAt: input.lastLoginAt } : {}),
    };

    return this.externalLogins[index];
  }

  async deleteExternalLoginByUserAndProvider(userId: string, provider: string): Promise<boolean> {
    const before = this.externalLogins.length;
    this.externalLogins = this.externalLogins.filter(
      item => !(item.userId === userId && item.provider === provider),
    );
    return this.externalLogins.length !== before;
  }

  async deleteUserById(userId: string): Promise<boolean> {
    const before = this.users.length;
    this.users = this.users.filter(u => u.id !== userId);

    if (this.users.length === before) return false;

    this.sessions = this.sessions.filter(s => s.userId !== userId);
    this.resetTokens = this.resetTokens.filter(t => t.userId !== userId);
    this.defaultSchedulesCreatedFor = this.defaultSchedulesCreatedFor.filter(id => id !== userId);
    return true;
  }
}

function extractSessionCookie(setCookieHeader: string[] | string | undefined): string {
  const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader ?? ''];
  const match = cookies.find(c => c.startsWith('ttw_session='));
  return match ? match.split(';')[0] : '';
}

function buildTestApp(options?: {
  authRepository?: InMemoryAuthRepository;
  emailSender?: jest.Mocked<IEmailSender>;
  rateLimitOptions?: { windowMs?: number; limit?: number; disabled?: boolean };
}) {
  const authRepository = options?.authRepository ?? new InMemoryAuthRepository();
  const emailSender: jest.Mocked<IEmailSender> = options?.emailSender ?? {
    sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
    sendGoogleLinkedEmail: jest.fn().mockResolvedValue(undefined),
    sendGoogleUnlinkedEmail: jest.fn().mockResolvedValue(undefined),
    sendSecondaryPasswordResetNoticeEmail: jest.fn().mockResolvedValue(undefined),
  };

  const app = createApp({
    authRepository,
    emailSender,
    rateLimitOptions: options?.rateLimitOptions ?? { disabled: true },
  });

  return { app, authRepository, emailSender };
}

describe('Auth routes & requireAuth protection', () => {
  it('should reject protected routes with 401 when unauthenticated or session expired', async () => {
    const { app, authRepository } = buildTestApp();

    const endpoints: Array<Promise<request.Response>> = [
      request(app).get('/api/auth/me'),
      request(app).get('/api/schedule'),
      request(app).get('/api/sessions/2026-12-09'),
      request(app).post('/api/sessions/2026-12-09/time-off').send({}),
      request(app).delete('/api/time-off/11111111-1111-1111-1111-111111111111'),
    ];

    const responses = await Promise.all(endpoints);

    for (const res of responses) {
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('UNAUTHORIZED');
    }

    const user = await authRepository.createUserWithDefaultSchedule({
      name: 'Expired User',
      email: 'expired@example.com',
      passwordHash: 'hash',
    });
    const rawExpiredToken = 'expired-token-value';
    const tokenHash = crypto.createHash('sha256').update(rawExpiredToken).digest('hex');

    await authRepository.createSession({
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() - 60_000),
    });

    const expiredRes = await request(app)
      .get('/api/auth/me')
      .set('Cookie', `ttw_session=${rawExpiredToken}`);

    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body.code).toBe('UNAUTHORIZED');
  });

  it('should validate registration fields, enforce unique email, and create user + schedule + cookie', async () => {
    const { app, authRepository } = buildTestApp();

    const shortNameRes = await request(app).post('/api/auth/register').send({
      name: 'A',
      email: 'user@example.com',
      password: 'Password1!',
      confirmPassword: 'Password1!',
      acceptedTerms: true,
    });

    expect(shortNameRes.status).toBe(400);
    expect(shortNameRes.body.code).toBe('AUTH_NAME_INVALID');

    const badEmailRes = await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'not-an-email',
      password: 'Password1!',
      confirmPassword: 'Password1!',
      acceptedTerms: true,
    });

    expect(badEmailRes.status).toBe(400);
    expect(badEmailRes.body.code).toBe('AUTH_EMAIL_INVALID');

    const weakPasswordRes = await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'password1',
      confirmPassword: 'password1',
      acceptedTerms: true,
    });

    expect(weakPasswordRes.status).toBe(400);
    expect(weakPasswordRes.body.code).toBe('AUTH_PASSWORD_WEAK');

    const mismatchRes = await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'Password1!',
      confirmPassword: 'Password2!',
      acceptedTerms: true,
    });

    expect(mismatchRes.status).toBe(400);
    expect(mismatchRes.body.code).toBe('AUTH_PASSWORD_MISMATCH');

    const termsRes = await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'Password1!',
      confirmPassword: 'Password1!',
      acceptedTerms: false,
    });

    expect(termsRes.status).toBe(400);
    expect(termsRes.body.code).toBe('AUTH_TERMS_REQUIRED');

    const successRes = await request(app).post('/api/auth/register').send({
      name: '  Alice Silva  ',
      email: '  Alice@Example.com ',
      password: 'Password1!',
      confirmPassword: 'Password1!',
      acceptedTerms: true,
      rules: 1,
    });

    expect(successRes.status).toBe(201);
    expect(successRes.body.user).toMatchObject({
      name: 'Alice Silva',
      email: 'alice@example.com',
      rules: 0,
    });
    expect(typeof successRes.body.user.lastLoginAt).toBe('string');
    expect(successRes.body.user.passwordHash).toBeUndefined();
    expect(authRepository.defaultSchedulesCreatedFor).toEqual([successRes.body.user.id]);

    const cookies = successRes.headers['set-cookie'] as unknown as string[];
    const sessionCookie = cookies.find(c => c.startsWith('ttw_session='));

    expect(sessionCookie).toBeDefined();
    expect(sessionCookie).toContain('HttpOnly');
    expect(sessionCookie).toContain('SameSite=Lax');
    expect(sessionCookie).toContain('Path=/');

    const duplicateRes = await request(app).post('/api/auth/register').send({
      name: 'Alice Clone',
      email: 'ALICE@example.com',
      password: 'Password1!',
      confirmPassword: 'Password1!',
      acceptedTerms: true,
    });

    expect(duplicateRes.status).toBe(409);
    expect(duplicateRes.body.code).toBe('AUTH_EMAIL_IN_USE');
  });

  it('should authenticate login, return /me, and revoke session on logout', async () => {
    const { app } = buildTestApp();

    await request(app).post('/api/auth/register').send({
      name: 'Bruno',
      email: 'bruno@example.com',
      password: 'Password1!',
      confirmPassword: 'Password1!',
      acceptedTerms: true,
    });

    const wrongPassRes = await request(app).post('/api/auth/login').send({
      email: 'bruno@example.com',
      password: 'WrongPassword1!',
    });

    expect(wrongPassRes.status).toBe(401);
    expect(wrongPassRes.body.code).toBe('AUTH_INVALID_CREDENTIALS');

    const unknownEmailRes = await request(app).post('/api/auth/login').send({
      email: 'nobody@example.com',
      password: 'Password1!',
    });

    expect(unknownEmailRes.status).toBe(401);
    expect(unknownEmailRes.body.code).toBe('AUTH_INVALID_CREDENTIALS');

    const loginRes = await request(app).post('/api/auth/login').send({
      email: ' BRUNO@example.com ',
      password: 'Password1!',
    });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.email).toBe('bruno@example.com');
    expect(loginRes.body.user.rules).toBe(0);
    expect(typeof loginRes.body.user.lastLoginAt).toBe('string');
    expect(loginRes.body.user.passwordHash).toBeUndefined();

    const cookie = extractSessionCookie(loginRes.headers['set-cookie']);

    expect(cookie).toContain('ttw_session=');

    const meRes = await request(app).get('/api/auth/me').set('Cookie', cookie);

    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('bruno@example.com');

    const logoutRes = await request(app).post('/api/auth/logout').set('Cookie', cookie);

    expect(logoutRes.status).toBe(204);

    const meAfterLogout = await request(app).get('/api/auth/me').set('Cookie', cookie);

    expect(meAfterLogout.status).toBe(401);
    expect(meAfterLogout.body.code).toBe('UNAUTHORIZED');
  });

  it('should handle forgot-password without enumeration and invalidate prior unused tokens', async () => {
    const { app, authRepository, emailSender } = buildTestApp();

    const unknownRes = await request(app).post('/api/auth/forgot-password').send({
      email: 'unknown@example.com',
      locale: 'pt-BR',
    });

    expect(unknownRes.status).toBe(200);
    expect(emailSender.sendPasswordResetEmail).not.toHaveBeenCalled();

    await request(app).post('/api/auth/register').send({
      name: 'Carla',
      email: 'carla@example.com',
      password: 'Password1!',
      confirmPassword: 'Password1!',
      acceptedTerms: true,
    });

    const firstRes = await request(app).post('/api/auth/forgot-password').send({
      email: 'carla@example.com',
      locale: 'pt-BR',
    });

    expect(firstRes.status).toBe(200);
    expect(authRepository.resetTokens).toHaveLength(1);

    const firstTokenHash = authRepository.resetTokens[0].tokenHash;

    const secondRes = await request(app).post('/api/auth/forgot-password').send({
      email: 'carla@example.com',
      locale: 'en-US',
    });

    expect(secondRes.status).toBe(200);
    expect(authRepository.resetTokens).toHaveLength(1);
    expect(authRepository.resetTokens[0].tokenHash).not.toBe(firstTokenHash);

    expect(emailSender.sendPasswordResetEmail).toHaveBeenCalledTimes(2);
    const secondCall = emailSender.sendPasswordResetEmail.mock.calls[1][0];

    expect(secondCall.to).toBe('carla@example.com');
    expect(secondCall.locale).toBe('en-US');
    expect(secondCall.resetUrl).toContain('/reset-password?token=');
  });

  it('should validate reset token states and complete password reset atomically', async () => {
    const { app, authRepository, emailSender } = buildTestApp();

    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Diego',
      email: 'diego@example.com',
      password: 'Password1!',
      confirmPassword: 'Password1!',
      acceptedTerms: true,
    });
    const oldSessionCookie = extractSessionCookie(regRes.headers['set-cookie']);

    const missingValidateRes = await request(app).get('/api/auth/reset-password/validate');

    expect(missingValidateRes.status).toBe(400);
    expect(missingValidateRes.body.code).toBe('AUTH_RESET_TOKEN_INVALID');

    const invalidValidateRes = await request(app).get(
      '/api/auth/reset-password/validate?token=does-not-exist',
    );

    expect(invalidValidateRes.status).toBe(400);
    expect(invalidValidateRes.body.code).toBe('AUTH_RESET_TOKEN_INVALID');

    await request(app).post('/api/auth/forgot-password').send({
      email: 'diego@example.com',
      locale: 'pt-BR',
    });

    const resetUrl = emailSender.sendPasswordResetEmail.mock.calls[0][0].resetUrl;
    const rawToken = new URL(resetUrl).searchParams.get('token') ?? '';

    const validRes = await request(app).get(`/api/auth/reset-password/validate?token=${rawToken}`);

    expect(validRes.status).toBe(200);
    expect(validRes.body).toEqual({ valid: true });

    const resetRes = await request(app).post('/api/auth/reset-password').send({
      token: rawToken,
      password: 'NewPassword2@',
      confirmPassword: 'NewPassword2@',
    });

    expect(resetRes.status).toBe(200);
    expect(resetRes.body.user.email).toBe('diego@example.com');

    const newSessionCookie = extractSessionCookie(resetRes.headers['set-cookie']);

    expect(newSessionCookie).toContain('ttw_session=');
    expect(newSessionCookie).not.toBe(oldSessionCookie);

    const oldMeRes = await request(app).get('/api/auth/me').set('Cookie', oldSessionCookie);

    expect(oldMeRes.status).toBe(401);

    const newMeRes = await request(app).get('/api/auth/me').set('Cookie', newSessionCookie);

    expect(newMeRes.status).toBe(200);

    const reuseValidateRes = await request(app).get(
      `/api/auth/reset-password/validate?token=${rawToken}`,
    );

    expect(reuseValidateRes.status).toBe(400);
    expect(reuseValidateRes.body.code).toBe('AUTH_RESET_TOKEN_INVALID');

    const oldPasswordLogin = await request(app).post('/api/auth/login').send({
      email: 'diego@example.com',
      password: 'Password1!',
    });

    expect(oldPasswordLogin.status).toBe(401);

    const newPasswordLogin = await request(app).post('/api/auth/login').send({
      email: 'diego@example.com',
      password: 'NewPassword2@',
    });

    expect(newPasswordLogin.status).toBe(200);

    const expiredRawToken = 'expired-reset-token';
    await authRepository.createPasswordResetToken({
      userId: regRes.body.user.id,
      tokenHash: crypto.createHash('sha256').update(expiredRawToken).digest('hex'),
      expiresAt: new Date(Date.now() - 10_000),
    });

    const expiredValidateRes = await request(app).get(
      `/api/auth/reset-password/validate?token=${expiredRawToken}`,
    );

    expect(expiredValidateRes.status).toBe(400);
    expect(expiredValidateRes.body.code).toBe('AUTH_RESET_TOKEN_EXPIRED');
  });

  it('should enforce rate limit and return 429 RATE_LIMIT_EXCEEDED when exceeded', async () => {
    const { app } = buildTestApp({
      rateLimitOptions: { windowMs: 60_000, limit: 2, disabled: false },
    });

    const first = await request(app).post('/api/auth/login').send({
      email: 'a@example.com',
      password: 'Password1!',
    });
    const second = await request(app).post('/api/auth/login').send({
      email: 'a@example.com',
      password: 'Password1!',
    });
    const third = await request(app).post('/api/auth/login').send({
      email: 'a@example.com',
      password: 'Password1!',
    });

    expect(first.status).toBe(401);
    expect(second.status).toBe(401);
    expect(third.status).toBe(429);
    expect(third.body).toEqual({
      message: 'Too many requests. Please try again later.',
      code: 'RATE_LIMIT_EXCEEDED',
    });
  });

  it('should prevent concurrent reset token replay and reject oversized reset tokens', async () => {
    const { app, emailSender } = buildTestApp();

    await request(app).post('/api/auth/register').send({
      name: 'Elena',
      email: 'elena@example.com',
      password: 'Password1!',
      confirmPassword: 'Password1!',
      acceptedTerms: true,
    });

    const oversizedRes = await request(app).get(
      `/api/auth/reset-password/validate?token=${'a'.repeat(129)}`,
    );

    expect(oversizedRes.status).toBe(400);
    expect(oversizedRes.body.code).toBe('AUTH_RESET_TOKEN_INVALID');

    await request(app).post('/api/auth/forgot-password').send({
      email: 'elena@example.com',
      locale: 'en-US',
    });

    const resetUrl = emailSender.sendPasswordResetEmail.mock.calls[0][0].resetUrl;
    const rawToken = new URL(resetUrl).searchParams.get('token') ?? '';

    const [firstAttempt, secondAttempt] = await Promise.all([
      request(app).post('/api/auth/reset-password').send({
        token: rawToken,
        password: 'NewPassword2@',
        confirmPassword: 'NewPassword2@',
      }),
      request(app).post('/api/auth/reset-password').send({
        token: rawToken,
        password: 'OtherPassword3#',
        confirmPassword: 'OtherPassword3#',
      }),
    ]);

    const statuses = [firstAttempt.status, secondAttempt.status].sort((a, b) => a - b);

    expect(statuses).toEqual([200, 400]);

    const failedAttempt = firstAttempt.status === 400 ? firstAttempt : secondAttempt;

    expect(failedAttempt.body.code).toBe('AUTH_RESET_TOKEN_INVALID');
  });

  it('should return 200 on forgot-password and clean up token if async email delivery fails', async () => {
    const errorSpy = jest.spyOn(logger, 'error').mockImplementation(() => undefined);
    const emailSender: jest.Mocked<IEmailSender> = {
      sendPasswordResetEmail: jest.fn().mockRejectedValue(new Error('SMTP connection timeout')),
      sendGoogleLinkedEmail: jest.fn().mockResolvedValue(undefined),
      sendGoogleUnlinkedEmail: jest.fn().mockResolvedValue(undefined),
      sendSecondaryPasswordResetNoticeEmail: jest.fn().mockResolvedValue(undefined),
    };
    const { app, authRepository } = buildTestApp({ emailSender });

    await request(app).post('/api/auth/register').send({
      name: 'Fernando',
      email: 'fernando@example.com',
      password: 'Password1!',
      confirmPassword: 'Password1!',
      acceptedTerms: true,
    });

    const res = await request(app).post('/api/auth/forgot-password').send({
      email: 'fernando@example.com',
      locale: 'pt-BR',
    });

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toEqual({ ok: true });

    await new Promise(resolve => {
      setTimeout(resolve, 20);
    });

    expect(authRepository.resetTokens).toHaveLength(0);
    expect(errorSpy).toHaveBeenCalled();
    const serializedLog = JSON.stringify(errorSpy.mock.calls);

    expect(serializedLog).not.toContain('fernando@example.com');
    expect(serializedLog).not.toContain('reset-password');
    errorSpy.mockRestore();
  });

  it('should pre-hash long passwords (>72 bytes) so characters past byte 72 are verified', async () => {
    const { app } = buildTestApp();
    const base75 = `${'a'.repeat(75)}1!`;
    const passwordA = `${base75}Alpha`;
    const passwordB = `${base75}Bravo`;

    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Gabriela',
      email: 'gabriela@example.com',
      password: passwordA,
      confirmPassword: passwordA,
      acceptedTerms: true,
    });

    expect(regRes.status).toBe(201);
    expect(regRes.headers['cache-control']).toBe('no-store');

    const wrongTailLogin = await request(app).post('/api/auth/login').send({
      email: 'gabriela@example.com',
      password: passwordB,
    });

    expect(wrongTailLogin.status).toBe(401);

    const exactLogin = await request(app).post('/api/auth/login').send({
      email: 'gabriela@example.com',
      password: passwordA,
    });

    expect(exactLogin.status).toBe(200);
  });

  it('should update user profile name via PATCH /api/auth/profile', async () => {
    const { app } = buildTestApp();

    const unauthRes = await request(app).patch('/api/auth/profile').send({ name: 'New Name' });

    expect(unauthRes.status).toBe(401);
    expect(unauthRes.body.code).toBe('UNAUTHORIZED');

    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Henrique',
      email: 'henrique@example.com',
      password: 'Password1!',
      confirmPassword: 'Password1!',
      acceptedTerms: true,
    });
    const cookie = extractSessionCookie(regRes.headers['set-cookie']);

    const invalidShortRes = await request(app)
      .patch('/api/auth/profile')
      .set('Cookie', cookie)
      .send({ name: 'H' });

    expect(invalidShortRes.status).toBe(400);
    expect(invalidShortRes.body.code).toBe('AUTH_NAME_INVALID');

    const invalidLongRes = await request(app)
      .patch('/api/auth/profile')
      .set('Cookie', cookie)
      .send({ name: 'H'.repeat(101) });

    expect(invalidLongRes.status).toBe(400);
    expect(invalidLongRes.body.code).toBe('AUTH_NAME_INVALID');

    const updateRes = await request(app)
      .patch('/api/auth/profile')
      .set('Cookie', cookie)
      .send({ name: '  Henrique Atualizado  ' });

    expect(updateRes.status).toBe(200);
    expect(updateRes.headers['cache-control']).toBe('no-store');
    expect(updateRes.body.user).toMatchObject({
      id: regRes.body.user.id,
      email: 'henrique@example.com',
      name: 'Henrique Atualizado',
    });
    expect(updateRes.body.user.passwordHash).toBeUndefined();
  });

  it('should update password and rotate session via PATCH /api/auth/password', async () => {
    const { app } = buildTestApp();

    const unauthRes = await request(app).patch('/api/auth/password').send({
      password: 'NewPassword2@',
      confirmPassword: 'NewPassword2@',
    });

    expect(unauthRes.status).toBe(401);

    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Isabela',
      email: 'isabela@example.com',
      password: 'Password1!',
      confirmPassword: 'Password1!',
      acceptedTerms: true,
    });
    const oldCookie = extractSessionCookie(regRes.headers['set-cookie']);

    const weakRes = await request(app)
      .patch('/api/auth/password')
      .set('Cookie', oldCookie)
      .send({
        password: 'weak',
        confirmPassword: 'weak',
      });

    expect(weakRes.status).toBe(400);
    expect(weakRes.body.code).toBe('AUTH_PASSWORD_WEAK');

    const mismatchRes = await request(app)
      .patch('/api/auth/password')
      .set('Cookie', oldCookie)
      .send({
        password: 'NewPassword2@',
        confirmPassword: 'OtherPassword2@',
      });

    expect(mismatchRes.status).toBe(400);
    expect(mismatchRes.body.code).toBe('AUTH_PASSWORD_MISMATCH');

    const updateRes = await request(app)
      .patch('/api/auth/password')
      .set('Cookie', oldCookie)
      .send({
        password: 'NewPassword2@',
        confirmPassword: 'NewPassword2@',
      });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.user.email).toBe('isabela@example.com');
    expect(updateRes.body.user.passwordHash).toBeUndefined();

    const newCookie = extractSessionCookie(updateRes.headers['set-cookie']);

    expect(newCookie).toContain('ttw_session=');
    expect(newCookie).not.toBe(oldCookie);

    const oldMeRes = await request(app).get('/api/auth/me').set('Cookie', oldCookie);

    expect(oldMeRes.status).toBe(401);

    const newMeRes = await request(app).get('/api/auth/me').set('Cookie', newCookie);

    expect(newMeRes.status).toBe(200);

    const oldLoginRes = await request(app).post('/api/auth/login').send({
      email: 'isabela@example.com',
      password: 'Password1!',
    });

    expect(oldLoginRes.status).toBe(401);

    const newLoginRes = await request(app).post('/api/auth/login').send({
      email: 'isabela@example.com',
      password: 'NewPassword2@',
    });

    expect(newLoginRes.status).toBe(200);
  });

  it('should require confirmation and cascade-delete account via DELETE /api/auth/account', async () => {
    const { app, authRepository } = buildTestApp();

    const unauthRes = await request(app)
      .delete('/api/auth/account')
      .send({ confirmation: 'confirm' });

    expect(unauthRes.status).toBe(401);

    const regPtRes = await request(app).post('/api/auth/register').send({
      name: 'Joao',
      email: 'joao@example.com',
      password: 'Password1!',
      confirmPassword: 'Password1!',
      acceptedTerms: true,
    });
    const ptCookie = extractSessionCookie(regPtRes.headers['set-cookie']);

    const badConfirmRes = await request(app)
      .delete('/api/auth/account')
      .set('Cookie', ptCookie)
      .send({ confirmation: 'delete' });

    expect(badConfirmRes.status).toBe(400);
    expect(badConfirmRes.body.code).toBe('AUTH_DELETE_CONFIRMATION_INVALID');

    const deletePtRes = await request(app)
      .delete('/api/auth/account')
      .set('Cookie', ptCookie)
      .send({ confirmation: '  CONFIRMO  ' });

    expect(deletePtRes.status).toBe(204);
    expect(authRepository.users).toHaveLength(0);
    expect(authRepository.sessions).toHaveLength(0);

    const setCookies = deletePtRes.headers['set-cookie'] as unknown as string[];
    const clearedCookie = setCookies.find(c => c.startsWith('ttw_session='));

    expect(clearedCookie).toContain('ttw_session=;');

    const meAfterDelete = await request(app).get('/api/auth/me').set('Cookie', ptCookie);

    expect(meAfterDelete.status).toBe(401);

    const regEnRes = await request(app).post('/api/auth/register').send({
      name: 'Jane',
      email: 'jane@example.com',
      password: 'Password1!',
      confirmPassword: 'Password1!',
      acceptedTerms: true,
    });
    const enCookie = extractSessionCookie(regEnRes.headers['set-cookie']);

    const deleteEnRes = await request(app)
      .delete('/api/auth/account')
      .set('Cookie', enCookie)
      .send({ confirmation: 'Confirm' });

    expect(deleteEnRes.status).toBe(204);
    expect(authRepository.users).toHaveLength(0);
    expect(authRepository.sessions).toHaveLength(0);
  });
});
