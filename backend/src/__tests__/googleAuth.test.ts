import crypto from 'node:crypto';
import type { PasswordResetToken, Session, User, UserExternalLogin } from '@prisma/client';
import type { Request } from 'express';
import type { OAuth2Client } from 'google-auth-library';
import request from 'supertest';
import { createApp } from '../app';
import type { CreateAuditLogData, IAuditLogRepository } from '../modules/audit/audit.repository';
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
import {
  GoogleIdTokenValidator,
  validateGoogleTokenPayload,
  type GoogleTokenPayload,
  type IGoogleIdTokenValidator,
} from '../modules/auth/googleIdTokenValidator';
import { env } from '../shared/config/env';
import type { IEmailSender } from '../shared/email/email.types';
import { ValidationError } from '../shared/errors/AppError';
import { sanitizeRequestContext } from '../shared/middleware/errorHandler';
import { logger } from '../shared/utils/logger';

class InMemoryGoogleAuthRepository implements IAuthRepository {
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
    const normalized = email.trim().toLowerCase();
    const user = this.users.find(u => u.email === normalized);
    return user ? this.attachExternalLogins(user) : null;
  }

  async findUserByLoginEmail(email: string): Promise<UserWithExternalLogins | null> {
    const normalized = email.trim().toLowerCase();
    const user = this.users.find(u => u.email === normalized || u.secondaryEmail === normalized);
    return user ? this.attachExternalLogins(user) : null;
  }

  async findAllUsersByAnyEmail(email: string): Promise<UserWithExternalLogins[]> {
    const normalized = email.trim().toLowerCase();
    return this.users
      .filter(u => u.email === normalized || u.secondaryEmail === normalized)
      .map(u => this.attachExternalLogins(u));
  }

  async isEmailTaken(email: string, exceptUserId?: string): Promise<boolean> {
    const normalized = email.trim().toLowerCase();
    return this.users.some(
      u => u.id !== exceptUserId && (u.email === normalized || u.secondaryEmail === normalized),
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
      email: input.email.trim().toLowerCase(),
      secondaryEmail: input.secondaryEmail ? input.secondaryEmail.trim().toLowerCase() : null,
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

  async completePasswordReset(
    input: CompletePasswordResetInput,
  ): Promise<UserWithExternalLogins> {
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
    const index = this.users.findIndex(u => u.id === userId);

    if (index === -1) return null;

    this.users[index] = { ...this.users[index], name, updatedAt: new Date() };
    return this.attachExternalLogins(this.users[index]);
  }

  async updateLastLoginAt(userId: string, loggedInAt: Date): Promise<void> {
    const index = this.users.findIndex(u => u.id === userId);

    if (index === -1) return;

    this.users[index] = {
      ...this.users[index],
      lastLoginAt: loggedInAt,
      updatedAt: loggedInAt,
    };
  }

  async updateUserEmails(input: UpdateUserEmailsInput): Promise<UserWithExternalLogins> {
    const index = this.users.findIndex(u => u.id === input.userId);

    if (index === -1) throw new Error('User not found');

    this.users[index] = {
      ...this.users[index],
      email: input.email.trim().toLowerCase(),
      secondaryEmail: input.secondaryEmail ? input.secondaryEmail.trim().toLowerCase() : null,
      updatedAt: new Date(),
    };

    return this.attachExternalLogins(this.users[index]);
  }

  async updatePasswordAndRotateSession(
    input: UpdatePasswordAndRotateSessionInput,
  ): Promise<UserWithExternalLogins | null> {
    const index = this.users.findIndex(u => u.id === input.userId);

    if (index === -1) return null;

    const updatedUser: User = {
      ...this.users[index],
      passwordHash: input.passwordHash,
      hasPassword: true,
      updatedAt: new Date(),
    };

    this.users[index] = updatedUser;
    this.sessions = this.sessions.filter(s => s.userId !== input.userId);

    await this.createSession({
      userId: input.userId,
      tokenHash: input.newSessionTokenHash,
      expiresAt: input.newSessionExpiresAt,
    });

    return this.attachExternalLogins(updatedUser);
  }

  async deleteUserById(userId: string): Promise<boolean> {
    const before = this.users.length;
    this.users = this.users.filter(u => u.id !== userId);

    if (this.users.length === before) return false;

    this.sessions = this.sessions.filter(s => s.userId !== userId);
    this.resetTokens = this.resetTokens.filter(t => t.userId !== userId);
    this.externalLogins = this.externalLogins.filter(e => e.userId !== userId);
    return true;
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
      email: input.email.trim().toLowerCase(),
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
      email: input.email.trim().toLowerCase(),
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
}

class InMemoryAuditLogRepository implements IAuditLogRepository {
  logs: CreateAuditLogData[] = [];

  async create(data: CreateAuditLogData): Promise<void> {
    this.logs.push(data);
  }
}

function extractCookie(setCookieHeader: string[] | string | undefined, name: string): string {
  const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader ?? ''];
  const match = cookies.find(c => c.startsWith(`${name}=`));
  return match ? match.split(';')[0] : '';
}

function findSetCookieLine(
  setCookieHeader: string[] | string | undefined,
  name: string,
): string | undefined {
  const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader ?? ''];
  return cookies.find(c => c.startsWith(`${name}=`));
}

function createValidatorMock(
  handler?: (idToken: string, expectedNonce: string | undefined) => Promise<GoogleTokenPayload>,
): jest.Mocked<IGoogleIdTokenValidator> {
  return {
    ensureConfigured: jest.fn(() => {
      if (!env.googleClientId)
        throw new ValidationError('Google sign-in is not configured.', 'AUTH_GOOGLE_NOT_CONFIGURED');
    }),
    validate: jest.fn(async (idToken, expectedNonce): Promise<GoogleTokenPayload> => {
      if (!env.googleClientId)
        throw new ValidationError('Google sign-in is not configured.', 'AUTH_GOOGLE_NOT_CONFIGURED');

      if (!expectedNonce)
        throw new ValidationError(
          'Google sign-in session has expired. Please try again.',
          'AUTH_GOOGLE_NONCE_EXPIRED',
        );

      if (handler) return handler(idToken, expectedNonce);

      return {
        subject: 'google-sub-1',
        email: 'google.user@example.com',
        emailVerified: true,
        name: 'Google User',
      };
    }),
  };
}

function buildTestApp(options?: {
  authRepository?: InMemoryGoogleAuthRepository;
  auditLogRepository?: InMemoryAuditLogRepository;
  emailSender?: jest.Mocked<IEmailSender>;
  googleIdTokenValidator?: jest.Mocked<IGoogleIdTokenValidator>;
}) {
  const authRepository = options?.authRepository ?? new InMemoryGoogleAuthRepository();
  const auditLogRepository = options?.auditLogRepository ?? new InMemoryAuditLogRepository();
  const emailSender: jest.Mocked<IEmailSender> = options?.emailSender ?? {
    sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
    sendGoogleLinkedEmail: jest.fn().mockResolvedValue(undefined),
    sendGoogleUnlinkedEmail: jest.fn().mockResolvedValue(undefined),
    sendSecondaryPasswordResetNoticeEmail: jest.fn().mockResolvedValue(undefined),
  };
  const googleIdTokenValidator = options?.googleIdTokenValidator ?? createValidatorMock();

  const app = createApp({
    authRepository,
    auditLogRepository,
    emailSender,
    googleIdTokenValidator,
    rateLimitOptions: { disabled: true },
  });

  return { app, authRepository, auditLogRepository, emailSender, googleIdTokenValidator };
}

describe('GoogleIdTokenValidator & payload validation', () => {
  const clientId = 'client-id-123.apps.googleusercontent.com';
  const expectedNonce = 'expected-nonce-abc';
  const validPayload = {
    iss: 'https://accounts.google.com',
    aud: clientId,
    azp: clientId,
    sub: 'google-sub-999',
    email: '  Alice.Google@Example.COM ',
    email_verified: true,
    nonce: expectedNonce,
    name: '  Alice Google  ',
    iat: 1000,
    exp: 2000,
  };

  it('should accept valid payloads with accounts.google.com or https://accounts.google.com and array aud', () => {
    const first = validateGoogleTokenPayload(validPayload, clientId, expectedNonce);

    expect(first).toEqual({
      subject: 'google-sub-999',
      email: 'alice.google@example.com',
      emailVerified: true,
      name: 'Alice Google',
    });

    const second = validateGoogleTokenPayload(
      {
        ...validPayload,
        iss: 'accounts.google.com',
        aud: ['other-client', clientId],
        azp: clientId,
        name: '   ',
      },
      clientId,
      expectedNonce,
    );

    expect(second.name).toBeNull();

    const third = validateGoogleTokenPayload(
      {
        ...validPayload,
        iss: 'accounts.google.com',
        aud: [clientId],
        azp: undefined,
      },
      clientId,
      expectedNonce,
    );

    expect(third.subject).toBe('google-sub-999');
  });

  it('should reject unconfigured clientId and missing/expired nonce', () => {
    expect(() => validateGoogleTokenPayload(validPayload, '', expectedNonce)).toThrow(
      ValidationError,
    );

    try {
      validateGoogleTokenPayload(validPayload, '', expectedNonce);
    } catch (error) {
      expect((error as ValidationError).code).toBe('AUTH_GOOGLE_NOT_CONFIGURED');
    }

    try {
      validateGoogleTokenPayload(validPayload, clientId, undefined);
      throw new Error('Expected error');
    } catch (error) {
      expect((error as ValidationError).code).toBe('AUTH_GOOGLE_NONCE_EXPIRED');
    }
  });

  it.each([
    ['undefined payload', undefined],
    ['invalid iss', { ...validPayload, iss: 'https://evil.example.com' }],
    ['mismatched aud', { ...validPayload, aud: 'other-client' }],
    ['multi-audience missing azp', { ...validPayload, aud: [clientId, 'other-client'], azp: undefined }],
    ['mismatched azp', { ...validPayload, azp: 'other-azp' }],
    ['unverified email', { ...validPayload, email_verified: false }],
    ['missing email', { ...validPayload, email: '   ' }],
    ['overlong email', { ...validPayload, email: `${'a'.repeat(246)}@gmail.com` }],
    ['email with newline', { ...validPayload, email: 'user\r\n@gmail.com' }],
    ['missing sub', { ...validPayload, sub: '' }],
    ['missing nonce', { ...validPayload, nonce: undefined }],
    ['mismatched nonce', { ...validPayload, nonce: 'wrong-nonce' }],
  ])('should reject %s with AUTH_GOOGLE_INVALID_CREDENTIAL', (_label, badPayload) => {
    try {
      validateGoogleTokenPayload(badPayload, clientId, expectedNonce);
      throw new Error('Expected validation failure');
    } catch (error) {
      expect(error).toBeInstanceOf(ValidationError);
      expect((error as ValidationError).code).toBe('AUTH_GOOGLE_INVALID_CREDENTIAL');
    }
  });

  it('should wrap OAuth2Client verification failures cleanly without network calls', async () => {
    const fakeClient = {
      verifyIdToken: jest.fn().mockRejectedValue(new Error('Invalid signature')),
    } as unknown as OAuth2Client;

    const validator = new GoogleIdTokenValidator(clientId, fakeClient);

    await expect(validator.validate('bad-jwt', expectedNonce)).rejects.toMatchObject({
      statusCode: 400,
      code: 'AUTH_GOOGLE_INVALID_CREDENTIAL',
    });

    await expect(validator.validate('   ', expectedNonce)).rejects.toMatchObject({
      statusCode: 400,
      code: 'AUTH_GOOGLE_INVALID_CREDENTIAL',
    });

    await expect(validator.validate('some-jwt', undefined)).rejects.toMatchObject({
      statusCode: 400,
      code: 'AUTH_GOOGLE_NONCE_EXPIRED',
    });
  });
});

describe('Google auth routes, secondary email, and credential redaction', () => {
  const originalGoogleClientId = env.googleClientId;

  beforeEach(() => {
    env.googleClientId = 'test-google-client-id.apps.googleusercontent.com';
  });

  afterEach(() => {
    env.googleClientId = originalGoogleClientId;
    jest.restoreAllMocks();
  });

  it('should return Google config enabled/disabled on GET /api/auth/google/config without 400', async () => {
    const { app } = buildTestApp();

    const enabledRes = await request(app).get('/api/auth/google/config');

    expect(enabledRes.status).toBe(200);
    expect(enabledRes.body).toEqual({
      enabled: true,
      clientId: 'test-google-client-id.apps.googleusercontent.com',
    });

    env.googleClientId = '';
    const disabledRes = await request(app).get('/api/auth/google/config');

    expect(disabledRes.status).toBe(200);
    expect(disabledRes.body).toEqual({
      enabled: false,
      clientId: null,
    });
  });

  it('should issue nonce and HttpOnly cookie on POST /api/auth/google/nonce', async () => {
    const { app } = buildTestApp();

    const res = await request(app).post('/api/auth/google/nonce');

    expect(res.status).toBe(200);
    expect(res.body.clientId).toBe('test-google-client-id.apps.googleusercontent.com');
    expect(typeof res.body.nonce).toBe('string');
    expect(res.body.nonce.length).toBeGreaterThan(20);

    const cookieLine = findSetCookieLine(res.headers['set-cookie'], 'ttw_google_nonce');

    expect(cookieLine).toContain(`ttw_google_nonce=${res.body.nonce}`);
    expect(cookieLine).toContain('HttpOnly');
    expect(cookieLine).toContain('Path=/');
    expect(cookieLine).toContain('Max-Age=300');

    env.googleClientId = '';
    const disabledRes = await request(app).post('/api/auth/google/nonce');

    expect(disabledRes.status).toBe(400);
    expect(disabledRes.body.code).toBe('AUTH_GOOGLE_NOT_CONFIGURED');
  });

  it('should create a Google-only user with default schedule, block password login, and allow setting password later', async () => {
    const validator = createValidatorMock(async () => ({
      subject: 'sub-new-user',
      email: 'newgoogle@example.com',
      emailVerified: true,
      name: null,
    }));
    const { app, authRepository, auditLogRepository } = buildTestApp({
      googleIdTokenValidator: validator,
    });

    const nonceRes = await request(app).post('/api/auth/google/nonce');
    const nonceCookie = extractCookie(nonceRes.headers['set-cookie'], 'ttw_google_nonce');

    const loginRes = await request(app)
      .post('/api/auth/google')
      .set('Cookie', nonceCookie)
      .send({ credential: 'valid-google-token', locale: 'en-US' });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user).toMatchObject({
      email: 'newgoogle@example.com',
      secondaryEmail: null,
      hasPassword: false,
      googleLinked: true,
      googleEmail: 'newgoogle@example.com',
      name: 'newgoogle',
    });
    expect(loginRes.body.user.passwordHash).toBeUndefined();
    expect(loginRes.body.user.providerUserId).toBeUndefined();

    expect(authRepository.defaultSchedulesCreatedFor).toEqual([loginRes.body.user.id]);
    expect(auditLogRepository.logs.some(log => log.action === 'GOOGLE_ACCOUNT_CREATED')).toBe(true);

    const clearedNonceLine = findSetCookieLine(
      loginRes.headers['set-cookie'],
      'ttw_google_nonce',
    );
    expect(clearedNonceLine).toContain('ttw_google_nonce=;');

    const sessionCookie = extractCookie(loginRes.headers['set-cookie'], 'ttw_session');

    expect(sessionCookie).toContain('ttw_session=');

    // Password login must fail generically with 401 when hasPassword === false
    const passwordAttempt = await request(app).post('/api/auth/login').send({
      email: 'newgoogle@example.com',
      password: 'Password1!',
    });

    expect(passwordAttempt.status).toBe(401);
    expect(passwordAttempt.body.code).toBe('AUTH_INVALID_CREDENTIALS');

    // Unlink must fail while hasPassword === false
    const unlinkBlocked = await request(app)
      .post('/api/auth/google/unlink')
      .set('Cookie', sessionCookie)
      .send({});

    expect(unlinkBlocked.status).toBe(400);
    expect(unlinkBlocked.body.code).toBe('AUTH_GOOGLE_PASSWORD_REQUIRED');

    // Setting a password flips hasPassword to true while preserving googleLinked
    const setPassRes = await request(app)
      .patch('/api/auth/password')
      .set('Cookie', sessionCookie)
      .send({
        password: 'StrongPassword1!',
        confirmPassword: 'StrongPassword1!',
      });

    expect(setPassRes.status).toBe(200);
    expect(setPassRes.body.user).toMatchObject({
      hasPassword: true,
      googleLinked: true,
      googleEmail: 'newgoogle@example.com',
    });

    const newSessionCookie = extractCookie(setPassRes.headers['set-cookie'], 'ttw_session');

    // Now password login works and Google unlink works
    const passwordLoginRes = await request(app).post('/api/auth/login').send({
      email: 'newgoogle@example.com',
      password: 'StrongPassword1!',
    });

    expect(passwordLoginRes.status).toBe(200);

    const unlinkOk = await request(app)
      .post('/api/auth/google/unlink')
      .set('Cookie', newSessionCookie)
      .send({ locale: 'pt-BR' });

    expect(unlinkOk.status).toBe(200);
    expect(unlinkOk.body.user).toMatchObject({
      hasPassword: true,
      googleLinked: false,
      googleEmail: null,
    });
  });

  it('should clear nonce cookie on failure and mask credential/nonce errors as 401 on POST /api/auth/google', async () => {
    const warnSpy = jest.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const { app } = buildTestApp();

    const missingCredRes = await request(app).post('/api/auth/google').send({});

    expect(missingCredRes.status).toBe(400);
    expect(missingCredRes.body.code).toBe('AUTH_GOOGLE_CREDENTIAL_REQUIRED');

    const badNonceRes = await request(app)
      .post('/api/auth/google')
      .send({ credential: 'secret-token-should-not-be-logged' });

    expect(badNonceRes.status).toBe(401);
    expect(badNonceRes.body.code).toBe('AUTH_GOOGLE_INVALID_CREDENTIAL');
    expect(findSetCookieLine(badNonceRes.headers['set-cookie'], 'ttw_google_nonce')).toContain(
      'ttw_google_nonce=;',
    );

    const serializedLogs = JSON.stringify(warnSpy.mock.calls);

    expect(serializedLogs).not.toContain('secret-token-should-not-be-logged');
  });

  it('should auto-link by verified email on Google sign-in without overwriting password or emails, and promote changed Google email on subsequent sub login', async () => {
    let currentGoogleEmail = 'existing@example.com';
    const validator = createValidatorMock(async () => ({
      subject: 'sub-existing-email',
      email: currentGoogleEmail,
      emailVerified: true,
      name: 'Existing User',
    }));
    const { app, authRepository, auditLogRepository } = buildTestApp({
      googleIdTokenValidator: validator,
    });

    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Existing User',
      email: 'existing@example.com',
      password: 'Password1!',
      confirmPassword: 'Password1!',
      acceptedTerms: true,
    });

    expect(regRes.status).toBe(201);

    // First Google login matches existing user by email and links sub
    const nonceRes1 = await request(app).post('/api/auth/google/nonce');
    const googleRes1 = await request(app)
      .post('/api/auth/google')
      .set('Cookie', extractCookie(nonceRes1.headers['set-cookie'], 'ttw_google_nonce'))
      .send({ credential: 'token-1' });

    expect(googleRes1.status).toBe(200);
    expect(googleRes1.body.user).toMatchObject({
      id: regRes.body.user.id,
      email: 'existing@example.com',
      secondaryEmail: null,
      hasPassword: true,
      googleLinked: true,
      googleEmail: 'existing@example.com',
    });

    // Google account email changes -> subsequent login by sub promotes new email and keeps old as secondaryEmail
    currentGoogleEmail = 'renamed.google@example.com';
    const nonceRes2 = await request(app).post('/api/auth/google/nonce');
    const googleRes2 = await request(app)
      .post('/api/auth/google')
      .set('Cookie', extractCookie(nonceRes2.headers['set-cookie'], 'ttw_google_nonce'))
      .send({ credential: 'token-2' });

    expect(googleRes2.status).toBe(200);
    expect(googleRes2.body.user).toMatchObject({
      id: regRes.body.user.id,
      email: 'renamed.google@example.com',
      secondaryEmail: 'existing@example.com',
      hasPassword: true,
      googleLinked: true,
      googleEmail: 'renamed.google@example.com',
    });
    expect(auditLogRepository.logs.some(log => log.action === 'GOOGLE_EMAIL_PROMOTED')).toBe(true);

    // If new Google email is already taken by another user, still log in without changing emails
    await authRepository.createUserWithDefaultSchedule({
      name: 'Other',
      email: 'taken@example.com',
      passwordHash: 'hash',
    });

    currentGoogleEmail = 'taken@example.com';
    const nonceRes3 = await request(app).post('/api/auth/google/nonce');
    const googleRes3 = await request(app)
      .post('/api/auth/google')
      .set('Cookie', extractCookie(nonceRes3.headers['set-cookie'], 'ttw_google_nonce'))
      .send({ credential: 'token-3' });

    expect(googleRes3.status).toBe(200);
    expect(googleRes3.body.user.email).toBe('renamed.google@example.com');
    expect(googleRes3.body.user.secondaryEmail).toBe('existing@example.com');
  });

  it('should refuse Google sign-in if matched user already has a different Google sub linked', async () => {
    const validator = createValidatorMock(async () => ({
      subject: 'different-sub',
      email: 'linked@example.com',
      emailVerified: true,
      name: 'Linked User',
    }));
    const { app, authRepository } = buildTestApp({ googleIdTokenValidator: validator });

    const user = await authRepository.createUserWithDefaultSchedule({
      name: 'Linked User',
      email: 'linked@example.com',
      passwordHash: 'hash',
    });

    await authRepository.createExternalLogin({
      userId: user.id,
      provider: 'google',
      providerUserId: 'original-sub',
      email: 'linked@example.com',
      emailVerified: true,
    });

    const nonceRes = await request(app).post('/api/auth/google/nonce');
    const res = await request(app)
      .post('/api/auth/google')
      .set('Cookie', extractCookie(nonceRes.headers['set-cookie'], 'ttw_google_nonce'))
      .send({ credential: 'token' });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('AUTH_GOOGLE_INVALID_CREDENTIAL');
  });

  it('should handle preview, link (including secondary email swap, idempotency, conflicts, and notice email), and unlink', async () => {
    let mockPayload: GoogleTokenPayload = {
      subject: 'sub-link-1',
      email: 'work.google@example.com',
      emailVerified: true,
      name: 'Work Google',
    };
    const validator = createValidatorMock(async () => mockPayload);
    const { app, authRepository, emailSender } = buildTestApp({
      googleIdTokenValidator: validator,
    });

    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Carlos',
      email: 'carlos@example.com',
      password: 'Password1!',
      confirmPassword: 'Password1!',
      acceptedTerms: true,
    });
    const sessionCookie = extractCookie(regRes.headers['set-cookie'], 'ttw_session');

    // Preview without nonce cookie -> 400 AUTH_GOOGLE_NONCE_EXPIRED
    const expiredPreview = await request(app)
      .post('/api/auth/google/link/preview')
      .set('Cookie', sessionCookie)
      .send({ credential: 'token' });

    expect(expiredPreview.status).toBe(400);
    expect(expiredPreview.body.code).toBe('AUTH_GOOGLE_NONCE_EXPIRED');

    // Issue nonce, preview keeps nonce cookie
    const nonceRes = await request(app).post('/api/auth/google/nonce');
    const nonceCookie = extractCookie(nonceRes.headers['set-cookie'], 'ttw_google_nonce');

    const previewRes = await request(app)
      .post('/api/auth/google/link/preview')
      .set('Cookie', [sessionCookie, nonceCookie])
      .send({ credential: 'token' });

    expect(previewRes.status).toBe(200);
    expect(previewRes.body).toEqual({
      googleEmail: 'work.google@example.com',
      emailWillChange: true,
      currentEmail: 'carlos@example.com',
    });
    expect(findSetCookieLine(previewRes.headers['set-cookie'], 'ttw_google_nonce')).toBeUndefined();

    // Link using the same nonce cookie, which IS cleared by /google/link
    const linkRes = await request(app)
      .post('/api/auth/google/link')
      .set('Cookie', [sessionCookie, nonceCookie])
      .send({ credential: 'token', locale: 'en-US' });

    expect(linkRes.status).toBe(200);
    expect(linkRes.body.user).toMatchObject({
      email: 'work.google@example.com',
      secondaryEmail: 'carlos@example.com',
      googleLinked: true,
      googleEmail: 'work.google@example.com',
      hasPassword: true,
    });
    expect(findSetCookieLine(linkRes.headers['set-cookie'], 'ttw_google_nonce')).toContain(
      'ttw_google_nonce=;',
    );
    expect(emailSender.sendGoogleLinkedEmail).toHaveBeenCalledWith({
      to: 'carlos@example.com',
      name: 'Carlos',
      googleEmail: 'work.google@example.com',
      previousEmail: 'carlos@example.com',
      emailChanged: true,
      locale: 'en-US',
    });

    // Idempotent link with same sub
    const nonceRes2 = await request(app).post('/api/auth/google/nonce');
    const idempotentRes = await request(app)
      .post('/api/auth/google/link')
      .set('Cookie', [
        sessionCookie,
        extractCookie(nonceRes2.headers['set-cookie'], 'ttw_google_nonce'),
      ])
      .send({ credential: 'token' });

    expect(idempotentRes.status).toBe(200);
    expect(emailSender.sendGoogleLinkedEmail).toHaveBeenCalledTimes(1);

    // Different sub for same user -> 409 AUTH_GOOGLE_ALREADY_LINKED
    mockPayload = {
      subject: 'sub-other',
      email: 'other.google@example.com',
      emailVerified: true,
      name: 'Other',
    };
    const nonceRes3 = await request(app).post('/api/auth/google/nonce');
    const alreadyLinkedPreview = await request(app)
      .post('/api/auth/google/link/preview')
      .set('Cookie', [
        sessionCookie,
        extractCookie(nonceRes3.headers['set-cookie'], 'ttw_google_nonce'),
      ])
      .send({ credential: 'token' });

    expect(alreadyLinkedPreview.status).toBe(409);
    expect(alreadyLinkedPreview.body.code).toBe('AUTH_GOOGLE_ALREADY_LINKED');

    // Unlink keeps secondaryEmail intact and sends notice email
    const unlinkRes = await request(app)
      .post('/api/auth/google/unlink')
      .set('Cookie', sessionCookie)
      .send({ locale: 'en-US' });

    expect(unlinkRes.status).toBe(200);
    expect(unlinkRes.body.user).toMatchObject({
      email: 'work.google@example.com',
      secondaryEmail: 'carlos@example.com',
      googleLinked: false,
      googleEmail: null,
    });
    expect(emailSender.sendGoogleUnlinkedEmail).toHaveBeenCalledWith({
      to: 'work.google@example.com',
      name: 'Carlos',
      locale: 'en-US',
    });

    // Unlink again -> 404 AUTH_GOOGLE_NOT_LINKED
    const unlinkMissing = await request(app)
      .post('/api/auth/google/unlink')
      .set('Cookie', sessionCookie)
      .send({});

    expect(unlinkMissing.status).toBe(404);
    expect(unlinkMissing.body.code).toBe('AUTH_GOOGLE_NOT_LINKED');

    // Re-link using secondaryEmail ('carlos@example.com') swaps primary and secondary cleanly
    mockPayload = {
      subject: 'sub-link-2',
      email: 'carlos@example.com',
      emailVerified: true,
      name: 'Carlos',
    };
    const nonceRes4 = await request(app).post('/api/auth/google/nonce');
    const swapLinkRes = await request(app)
      .post('/api/auth/google/link')
      .set('Cookie', [
        sessionCookie,
        extractCookie(nonceRes4.headers['set-cookie'], 'ttw_google_nonce'),
      ])
      .send({ credential: 'token' });

    expect(swapLinkRes.status).toBe(200);
    expect(swapLinkRes.body.user).toMatchObject({
      email: 'carlos@example.com',
      secondaryEmail: 'work.google@example.com',
      googleLinked: true,
      googleEmail: 'carlos@example.com',
    });

    // Another user trying to link same sub -> 409 AUTH_GOOGLE_SUB_IN_USE
    const user2Reg = await request(app).post('/api/auth/register').send({
      name: 'Diana',
      email: 'diana@example.com',
      password: 'Password1!',
      confirmPassword: 'Password1!',
      acceptedTerms: true,
    });
    const user2Cookie = extractCookie(user2Reg.headers['set-cookie'], 'ttw_session');

    const nonceRes5 = await request(app).post('/api/auth/google/nonce');
    const subInUseRes = await request(app)
      .post('/api/auth/google/link')
      .set('Cookie', [
        user2Cookie,
        extractCookie(nonceRes5.headers['set-cookie'], 'ttw_google_nonce'),
      ])
      .send({ credential: 'token' });

    expect(subInUseRes.status).toBe(409);
    expect(subInUseRes.body.code).toBe('AUTH_GOOGLE_SUB_IN_USE');

    // Another user trying to link new sub with email equal to Carlos's secondaryEmail -> 409 AUTH_GOOGLE_EMAIL_IN_USE
    mockPayload = {
      subject: 'sub-diana-conflict',
      email: 'work.google@example.com',
      emailVerified: true,
      name: 'Diana',
    };
    const nonceRes6 = await request(app).post('/api/auth/google/nonce');
    const emailInUseRes = await request(app)
      .post('/api/auth/google/link/preview')
      .set('Cookie', [
        user2Cookie,
        extractCookie(nonceRes6.headers['set-cookie'], 'ttw_google_nonce'),
      ])
      .send({ credential: 'token' });

    expect(emailInUseRes.status).toBe(409);
    expect(emailInUseRes.body.code).toBe('AUTH_GOOGLE_EMAIL_IN_USE');

    // Registering with Carlos's secondaryEmail -> 409 AUTH_EMAIL_IN_USE
    const conflictReg = await request(app).post('/api/auth/register').send({
      name: 'Intruder',
      email: 'work.google@example.com',
      password: 'Password1!',
      confirmPassword: 'Password1!',
      acceptedTerms: true,
    });

    expect(conflictReg.status).toBe(409);
    expect(conflictReg.body.code).toBe('AUTH_EMAIL_IN_USE');

    // Login with secondaryEmail works
    const secondaryLogin = await request(app).post('/api/auth/login').send({
      email: 'work.google@example.com',
      password: 'Password1!',
    });

    expect(secondaryLogin.status).toBe(200);
    expect(secondaryLogin.body.user.id).toBe(regRes.body.user.id);

    // Forgot password with secondaryEmail sends reset email to secondaryEmail AND security notice to primary email
    const forgotRes = await request(app).post('/api/auth/forgot-password').send({
      email: 'work.google@example.com',
      locale: 'pt-BR',
    });

    expect(forgotRes.status).toBe(200);
    expect(emailSender.sendPasswordResetEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'work.google@example.com',
        locale: 'pt-BR',
      }),
    );
    expect(emailSender.sendSecondaryPasswordResetNoticeEmail).toHaveBeenCalledWith({
      to: 'carlos@example.com',
      name: 'Carlos',
      secondaryEmail: 'work.google@example.com',
      locale: 'pt-BR',
    });
    expect(authRepository.users.length).toBe(2);
  });

  it('should set hasPassword to true and preserve googleLinked on POST /api/auth/reset-password', async () => {
    const validator = createValidatorMock(async () => ({
      subject: 'sub-reset-pass',
      email: 'resetgoogle@example.com',
      emailVerified: true,
      name: 'Reset Google',
    }));
    const { app } = buildTestApp({ googleIdTokenValidator: validator });

    const nonceRes = await request(app).post('/api/auth/google/nonce');
    const googleRes = await request(app)
      .post('/api/auth/google')
      .set('Cookie', extractCookie(nonceRes.headers['set-cookie'], 'ttw_google_nonce'))
      .send({ credential: 'token' });

    expect(googleRes.status).toBe(200);
    expect(googleRes.body.user.hasPassword).toBe(false);

    // Send forgot-password for Google-only user, capture token via emailSender mock? Wait - let's inspect the spy!
    const resetSender: jest.Mocked<IEmailSender> = {
      sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
      sendGoogleLinkedEmail: jest.fn().mockResolvedValue(undefined),
      sendGoogleUnlinkedEmail: jest.fn().mockResolvedValue(undefined),
      sendSecondaryPasswordResetNoticeEmail: jest.fn().mockResolvedValue(undefined),
    };
    const appWithSpy = buildTestApp({
      googleIdTokenValidator: validator,
      emailSender: resetSender,
    });

    const nonceRes2 = await request(appWithSpy.app).post('/api/auth/google/nonce');
    await request(appWithSpy.app)
      .post('/api/auth/google')
      .set('Cookie', extractCookie(nonceRes2.headers['set-cookie'], 'ttw_google_nonce'))
      .send({ credential: 'token' });

    await request(appWithSpy.app).post('/api/auth/forgot-password').send({
      email: 'resetgoogle@example.com',
      locale: 'en-US',
    });

    const resetUrl = resetSender.sendPasswordResetEmail.mock.calls[0][0].resetUrl;
    const rawToken = new URL(resetUrl).searchParams.get('token');

    const resetRes = await request(appWithSpy.app).post('/api/auth/reset-password').send({
      token: rawToken,
      password: 'NewPassword1!',
      confirmPassword: 'NewPassword1!',
    });

    expect(resetRes.status).toBe(200);
    expect(resetRes.body.user).toMatchObject({
      email: 'resetgoogle@example.com',
      hasPassword: true,
      googleLinked: true,
      googleEmail: 'resetgoogle@example.com',
    });
  });

  it('should redact credential and nonce in ErrorLog requestContext sanitization', () => {
    const context = sanitizeRequestContext({
      query: {},
      params: {},
      body: {
        credential: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.secret-payload',
        nonce: 'secret-nonce-value',
        locale: 'en-US',
      },
    } as unknown as Request);

    expect(context).toEqual({
      body: {
        credential: '[REDACTED]',
        nonce: '[REDACTED]',
        locale: 'en-US',
      },
    });
  });
});
