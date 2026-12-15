import crypto from 'node:crypto';
import type {
  ErrorLog,
  PasswordResetToken,
  Session,
  User,
  UserExternalLogin,
} from '@prisma/client';
import request from 'supertest';
import { createApp } from '../app';
import type { IAdminRepository } from '../modules/admin/admin.repository';
import type { AdminUserRecord } from '../modules/admin/admin.types';
import type {
  CreateErrorLogInput,
  ErrorLogFilter,
  IErrorLogRepository,
} from '../modules/admin/errorLog.repository';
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
import type { IWorkScheduleRepository } from '../modules/schedules/schedules.repository';
import type { IEmailSender } from '../shared/email/email.types';
import { logger } from '../shared/utils/logger';

class InMemoryAuthAndAdminRepository implements IAuthRepository, IAdminRepository {
  users: User[] = [];
  sessions: Session[] = [];
  externalLogins: UserExternalLogin[] = [];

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

  async invalidateUnusedResetTokensForUser(_userId: string): Promise<void> {
    return undefined;
  }

  async createPasswordResetToken(
    input: CreatePasswordResetTokenInput,
  ): Promise<PasswordResetToken> {
    return {
      id: crypto.randomUUID(),
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      usedAt: null,
      createdAt: new Date(),
    };
  }

  async createPasswordResetTokenReplacingUnused(
    input: CreatePasswordResetTokenInput,
  ): Promise<PasswordResetToken> {
    return this.createPasswordResetToken(input);
  }

  async deleteResetTokenByHash(_tokenHash: string): Promise<void> {
    return undefined;
  }

  async findResetTokenByHash(_tokenHash: string): Promise<PasswordResetToken | null> {
    return null;
  }

  async completePasswordReset(input: CompletePasswordResetInput): Promise<UserWithExternalLogins> {
    const user = this.users.find(u => u.id === input.userId);

    if (!user) throw new Error('User not found');

    return this.attachExternalLogins(user);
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
      email: input.email,
      secondaryEmail: input.secondaryEmail,
      updatedAt: new Date(),
    };
    return this.attachExternalLogins(this.users[index]);
  }

  async updatePasswordAndRotateSession(
    input: UpdatePasswordAndRotateSessionInput,
  ): Promise<UserWithExternalLogins | null> {
    const user = this.users.find(u => u.id === input.userId);
    return user ? this.attachExternalLogins(user) : null;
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

  async findAllUsers(): Promise<AdminUserRecord[]> {
    return [...this.users]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map(u => ({
        id: u.id,
        name: u.name,
        email: u.email,
        rules: u.rules,
        createdAt: u.createdAt,
        lastLoginAt: u.lastLoginAt,
      }));
  }

  async deleteUserById(userId: string): Promise<boolean> {
    const before = this.users.length;
    this.users = this.users.filter(u => u.id !== userId);

    if (this.users.length === before) return false;

    this.sessions = this.sessions.filter(s => s.userId !== userId);
    return true;
  }
}

class InMemoryErrorLogRepository implements IErrorLogRepository {
  logs: ErrorLog[] = [];

  async create(data: CreateErrorLogInput): Promise<void> {
    const record: ErrorLog = {
      id: crypto.randomUUID(),
      userId: data.userId,
      userEmail: data.userEmail,
      method: data.method,
      path: data.path,
      statusCode: data.statusCode,
      errorCode: data.errorCode,
      message: data.message,
      stackTrace: data.stackTrace,
      requestContext: data.requestContext as ErrorLog['requestContext'],
      createdAt: new Date(),
    };

    this.logs.push(record);
  }

  async findMany(filter: ErrorLogFilter): Promise<ErrorLog[]> {
    const limit = Math.min(Math.max(Math.trunc(filter.limit ?? 100), 1), 500);

    return [...this.logs]
      .filter(log => {
        if (filter.from && log.createdAt.getTime() < filter.from.getTime()) return false;

        if (filter.to && log.createdAt.getTime() > filter.to.getTime()) return false;

        return true;
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }
}

async function seedSessionForUser(
  repo: InMemoryAuthAndAdminRepository,
  options: { name: string; email: string; rules: number; createdAt?: Date; lastLoginAt?: Date | null },
): Promise<{ user: User; cookie: string }> {
  const createdAt = options.createdAt ?? new Date();
  const user: User = {
    id: crypto.randomUUID(),
    email: options.email,
    secondaryEmail: null,
    name: options.name,
    passwordHash: 'hashed-password-secret',
    hasPassword: true,
    rules: options.rules,
    lastLoginAt: options.lastLoginAt === undefined ? createdAt : options.lastLoginAt,
    createdAt,
    updatedAt: createdAt,
  };

  repo.users.push(user);

  const rawToken = crypto.randomBytes(16).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

  await repo.createSession({
    userId: user.id,
    tokenHash,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  });

  return { user, cookie: `ttw_session=${rawToken}` };
}

function buildTestApp(options?: {
  repo?: InMemoryAuthAndAdminRepository;
  errorLogRepo?: IErrorLogRepository;
  scheduleRepository?: IWorkScheduleRepository;
  resolveTestUserId?: () => Promise<string>;
  resolveTestUserRules?: () => Promise<number>;
}) {
  const repo = options?.repo ?? new InMemoryAuthAndAdminRepository();
  const errorLogRepo = options?.errorLogRepo ?? new InMemoryErrorLogRepository();
  const emailSender: jest.Mocked<IEmailSender> = {
    sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
    sendGoogleLinkedEmail: jest.fn().mockResolvedValue(undefined),
    sendGoogleUnlinkedEmail: jest.fn().mockResolvedValue(undefined),
    sendSecondaryPasswordResetNoticeEmail: jest.fn().mockResolvedValue(undefined),
  };

  const app = createApp({
    authRepository: repo,
    adminRepository: repo,
    errorLogRepository: errorLogRepo,
    emailSender,
    scheduleRepository: options?.scheduleRepository,
    resolveTestUserId: options?.resolveTestUserId,
    resolveTestUserRules: options?.resolveTestUserRules,
    rateLimitOptions: { disabled: true },
  });

  return { app, repo, errorLogRepo };
}

describe('Admin routes & automatic ErrorLog persistence', () => {
  it('should reject unauthenticated requests with 401 UNAUTHORIZED', async () => {
    const { app } = buildTestApp();
    const targetId = crypto.randomUUID();

    const responses = await Promise.all([
      request(app).get('/api/admin/users'),
      request(app).delete(`/api/admin/users/${targetId}`).send({ confirmation: 'confirm' }),
      request(app).get('/api/admin/error-logs'),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('UNAUTHORIZED');
    }
  });

  it('should reject non-admin users (rules = 0) with 403 ADMIN_FORBIDDEN', async () => {
    const { app, repo } = buildTestApp();
    const { cookie } = await seedSessionForUser(repo, {
      name: 'Standard User',
      email: 'standard@example.com',
      rules: 0,
    });

    const responses = await Promise.all([
      request(app).get('/api/admin/users').set('Cookie', cookie),
      request(app)
        .delete(`/api/admin/users/${crypto.randomUUID()}`)
        .set('Cookie', cookie)
        .send({ confirmation: 'confirm' }),
      request(app).get('/api/admin/error-logs').set('Cookie', cookie),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('ADMIN_FORBIDDEN');
    }

    const fallbackApp = buildTestApp({
      repo,
      resolveTestUserId: async () => repo.users[0].id,
      resolveTestUserRules: async () => 0,
    }).app;

    const fallbackRes = await request(fallbackApp).get('/api/admin/users');

    expect(fallbackRes.status).toBe(403);
    expect(fallbackRes.body.code).toBe('ADMIN_FORBIDDEN');
  });

  it('should list sanitized users (without passwordHash) for admin via GET /api/admin/users', async () => {
    const { app, repo } = buildTestApp();
    const { cookie, user: adminUser } = await seedSessionForUser(repo, {
      name: 'Admin User',
      email: 'admin@example.com',
      rules: 1,
      createdAt: new Date('2026-12-09T10:00:00.000Z'),
      lastLoginAt: new Date('2026-12-10T09:00:00.000Z'),
    });

    await seedSessionForUser(repo, {
      name: 'Member User',
      email: 'member@example.com',
      rules: 0,
      createdAt: new Date('2026-12-10T08:00:00.000Z'),
      lastLoginAt: null,
    });

    const res = await request(app).get('/api/admin/users').set('Cookie', cookie);

    expect(res.status).toBe(200);
    expect(res.body.users).toHaveLength(2);
    expect(res.body.users[0]).toEqual({
      id: expect.any(String),
      name: 'Member User',
      email: 'member@example.com',
      rules: 0,
      createdAt: '2026-12-10T08:00:00.000Z',
      lastLoginAt: null,
    });
    expect(res.body.users[1]).toEqual({
      id: adminUser.id,
      name: 'Admin User',
      email: 'admin@example.com',
      rules: 1,
      createdAt: '2026-12-09T10:00:00.000Z',
      lastLoginAt: '2026-12-10T09:00:00.000Z',
    });

    for (const user of res.body.users)
      expect(user.passwordHash).toBeUndefined();
  });

  it('should validate UUID, block self-deletion, require confirmation, and delete target user via DELETE /api/admin/users/:userId', async () => {
    const { app, repo } = buildTestApp();
    const { cookie: adminCookie, user: adminUser } = await seedSessionForUser(repo, {
      name: 'Admin',
      email: 'admin@example.com',
      rules: 1,
    });
    const { user: memberUser } = await seedSessionForUser(repo, {
      name: 'Member',
      email: 'member@example.com',
      rules: 0,
    });

    const invalidIdRes = await request(app)
      .delete('/api/admin/users/not-a-uuid')
      .set('Cookie', adminCookie)
      .send({ confirmation: 'confirm' });

    expect(invalidIdRes.status).toBe(400);
    expect(invalidIdRes.body.code).toBe('ADMIN_INVALID_USER_ID');

    const selfDeleteRes = await request(app)
      .delete(`/api/admin/users/${adminUser.id}`)
      .set('Cookie', adminCookie)
      .send({ confirmation: 'confirm' });

    expect(selfDeleteRes.status).toBe(400);
    expect(selfDeleteRes.body.code).toBe('ADMIN_CANNOT_DELETE_SELF');

    const uppercaseSelfDeleteRes = await request(app)
      .delete(`/api/admin/users/${adminUser.id.toUpperCase()}`)
      .set('Cookie', adminCookie)
      .send({ confirmation: 'confirm' });

    expect(uppercaseSelfDeleteRes.status).toBe(400);
    expect(uppercaseSelfDeleteRes.body.code).toBe('ADMIN_CANNOT_DELETE_SELF');

    const badConfirmRes = await request(app)
      .delete(`/api/admin/users/${memberUser.id}`)
      .set('Cookie', adminCookie)
      .send({ confirmation: 'yes' });

    expect(badConfirmRes.status).toBe(400);
    expect(badConfirmRes.body.code).toBe('AUTH_DELETE_CONFIRMATION_INVALID');

    const missingUserRes = await request(app)
      .delete(`/api/admin/users/${crypto.randomUUID()}`)
      .set('Cookie', adminCookie)
      .send({ confirmation: 'CONFIRMO' });

    expect(missingUserRes.status).toBe(404);
    expect(missingUserRes.body.code).toBe('ADMIN_USER_NOT_FOUND');

    const deleteRes = await request(app)
      .delete(`/api/admin/users/${memberUser.id}`)
      .set('Cookie', adminCookie)
      .send({ confirmation: '  Confirm  ' });

    expect(deleteRes.status).toBe(204);
    expect(repo.users.some(u => u.id === memberUser.id)).toBe(false);
    expect(repo.sessions.some(s => s.userId === memberUser.id)).toBe(false);
  });

  it('should list and filter error logs by date, from/to, and limit via GET /api/admin/error-logs', async () => {
    const errorLogRepo = new InMemoryErrorLogRepository();
    const { app, repo } = buildTestApp({ errorLogRepo });
    const { cookie } = await seedSessionForUser(repo, {
      name: 'Admin',
      email: 'admin@example.com',
      rules: 1,
    });

    errorLogRepo.logs.push(
      {
        id: crypto.randomUUID(),
        userId: null,
        userEmail: 'old@example.com',
        method: 'POST',
        path: '/api/auth/login',
        statusCode: 401,
        errorCode: 'AUTH_INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
        stackTrace: null,
        requestContext: { body: { email: 'old@example.com', password: '[REDACTED]' } },
        createdAt: new Date('2026-12-08T14:00:00.000Z'),
      },
      {
        id: crypto.randomUUID(),
        userId: null,
        userEmail: 'day@example.com',
        method: 'POST',
        path: '/api/auth/register',
        statusCode: 400,
        errorCode: 'AUTH_PASSWORD_WEAK',
        message: 'Password weak',
        stackTrace: null,
        requestContext: null,
        createdAt: new Date('2026-12-10T10:30:00.000Z'),
      },
      {
        id: crypto.randomUUID(),
        userId: null,
        userEmail: 'latest@example.com',
        method: 'GET',
        path: '/api/schedule',
        statusCode: 500,
        errorCode: 'P2002',
        message: 'Database failure',
        stackTrace: 'Error: Database failure',
        requestContext: null,
        createdAt: new Date('2026-12-10T18:00:00.000Z'),
      },
    );

    const allRes = await request(app).get('/api/admin/error-logs').set('Cookie', cookie);

    expect(allRes.status).toBe(200);
    expect(allRes.body.logs).toHaveLength(3);
    expect(allRes.body.logs[0].userEmail).toBe('latest@example.com');

    const byDateRes = await request(app)
      .get('/api/admin/error-logs?date=2026-12-10')
      .set('Cookie', cookie);

    expect(byDateRes.status).toBe(200);
    expect(byDateRes.body.logs).toHaveLength(2);
    expect(byDateRes.body.logs.map((l: { userEmail: string }) => l.userEmail)).toEqual([
      'latest@example.com',
      'day@example.com',
    ]);

    const byRangeLimitRes = await request(app)
      .get(
        '/api/admin/error-logs?from=2026-12-10T00:00:00.000Z&to=2026-12-10T23:59:59.999Z&limit=1',
      )
      .set('Cookie', cookie);

    expect(byRangeLimitRes.status).toBe(200);
    expect(byRangeLimitRes.body.logs).toHaveLength(1);
    expect(byRangeLimitRes.body.logs[0].userEmail).toBe('latest@example.com');

    const invalidDateRes = await request(app)
      .get('/api/admin/error-logs?date=10-12-2026')
      .set('Cookie', cookie);

    expect(invalidDateRes.status).toBe(400);

    const invalidIsoRes = await request(app)
      .get('/api/admin/error-logs?from=not-a-timestamp')
      .set('Cookie', cookie);

    expect(invalidIsoRes.status).toBe(400);
    expect(invalidIsoRes.body.code).toBe('ADMIN_INVALID_LOG_DATE');
  });

  it('should persist AppError and unhandled 500 errors with redacted context, and skip GET /api/auth/me 401', async () => {
    const loggerErrorSpy = jest.spyOn(logger, 'error').mockImplementation(() => undefined);
    const errorLogRepo = new InMemoryErrorLogRepository();
    const failingScheduleRepo: jest.Mocked<IWorkScheduleRepository> = {
      findByUserId: jest
        .fn()
        .mockRejectedValue(Object.assign(new Error('Unique constraint failed'), { code: 'P2002' })),
      createDefault: jest.fn(),
      upsert: jest.fn(),
    };
    const { app, repo } = buildTestApp({
      errorLogRepo,
      scheduleRepository: failingScheduleRepo,
    });

    const anonymousMeRes = await request(app).get('/api/auth/me');

    expect(anonymousMeRes.status).toBe(401);
    expect(anonymousMeRes.body.code).toBe('UNAUTHORIZED');

    await new Promise(resolve => {
      setTimeout(resolve, 10);
    });

    expect(errorLogRepo.logs).toHaveLength(0);

    const validationRes = await request(app).post('/api/auth/register').send({
      name: 'Lucas',
      email: '  Lucas@Example.com ',
      password: 'weak',
      confirmPassword: 'weak',
      token: 'secret-token-value',
      authorization: 'Bearer abc',
      acceptedTerms: true,
    });

    expect(validationRes.status).toBe(400);
    expect(validationRes.body.code).toBe('AUTH_PASSWORD_WEAK');

    const { cookie, user } = await seedSessionForUser(repo, {
      name: 'Maria',
      email: 'maria@example.com',
      rules: 0,
    });

    const serverErrorRes = await request(app)
      .get('/api/schedule?token=my-secret-query-token&view=full')
      .set('Cookie', cookie);

    expect(serverErrorRes.status).toBe(500);
    expect(serverErrorRes.body.code).toBe('INTERNAL_SERVER_ERROR');

    await new Promise(resolve => {
      setTimeout(resolve, 10);
    });

    expect(errorLogRepo.logs).toHaveLength(2);

    const validationLog = errorLogRepo.logs[0];

    expect(validationLog).toMatchObject({
      userId: null,
      userEmail: 'lucas@example.com',
      method: 'POST',
      path: '/api/auth/register',
      statusCode: 400,
      errorCode: 'AUTH_PASSWORD_WEAK',
    });
    expect(validationLog.requestContext).toEqual({
      body: {
        name: 'Lucas',
        email: '  Lucas@Example.com ',
        password: '[REDACTED]',
        confirmPassword: '[REDACTED]',
        token: '[REDACTED]',
        authorization: '[REDACTED]',
        acceptedTerms: true,
      },
    });

    const unhandledLog = errorLogRepo.logs[1];

    expect(unhandledLog).toMatchObject({
      userId: user.id,
      userEmail: 'maria@example.com',
      method: 'GET',
      path: '/api/schedule',
      statusCode: 500,
      errorCode: 'P2002',
      message: 'Unique constraint failed',
    });
    expect(unhandledLog.stackTrace).toContain('Unique constraint failed');
    expect(unhandledLog.requestContext).toEqual({
      query: {
        token: '[REDACTED]',
        view: 'full',
      },
    });

    loggerErrorSpy.mockRestore();
  });

  it('should not block error responses when errorLogRepository.create fails', async () => {
    const loggerErrorSpy = jest.spyOn(logger, 'error').mockImplementation(() => undefined);
    const failingLogRepo: IErrorLogRepository = {
      create: jest.fn().mockRejectedValue(new Error('DB connection lost')),
      findMany: jest.fn().mockResolvedValue([]),
    };
    const { app } = buildTestApp({ errorLogRepo: failingLogRepo });

    const res = await request(app).post('/api/auth/login').send({
      email: 'anyone@example.com',
      password: 'Password1!',
    });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('AUTH_INVALID_CREDENTIALS');

    await new Promise(resolve => {
      setTimeout(resolve, 10);
    });

    expect(failingLogRepo.create).toHaveBeenCalledTimes(1);
    expect(loggerErrorSpy).toHaveBeenCalledWith('Failed to persist error log', {
      reason: 'DB connection lost',
    });

    loggerErrorSpy.mockRestore();
  });
});
