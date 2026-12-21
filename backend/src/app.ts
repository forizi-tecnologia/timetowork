import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { createAdminRouter } from './modules/admin/admin.routes';
import type { IAdminRepository } from './modules/admin/admin.repository';
import type { IErrorLogRepository } from './modules/admin/errorLog.repository';
import type { IAuditLogRepository } from './modules/audit/audit.repository';
import { AuthRepository, type IAuthRepository } from './modules/auth/auth.repository';
import { createAuthRouter } from './modules/auth/auth.routes';
import type { IGoogleIdTokenValidator } from './modules/auth/googleIdTokenValidator';
import { createHealthRouter } from './modules/health/health.routes';
import type { IHealthRepository } from './modules/health/health.repository';
import { createReportsRouter } from './modules/reports/reports.routes';
import { createScheduleRouter } from './modules/schedules/schedules.routes';
import type { IWorkScheduleRepository } from './modules/schedules/schedules.repository';
import { createSessionsRouter } from './modules/sessions/sessions.routes';
import type { IWorkSessionRepository } from './modules/sessions/sessions.repository';
import {
  createSessionSnackBreaksRouter,
  createSnackBreaksRouter,
} from './modules/snack-breaks/snack-breaks.routes';
import type { ISnackBreakRepository } from './modules/snack-breaks/snack-breaks.repository';
import {
  createSessionTimeOffRouter,
  createTimeOffRouter,
} from './modules/time-off/time-off.routes';
import type { ITimeOffRepository } from './modules/time-off/time-off.repository';
import { env } from './shared/config/env';
import {
  type ITransactionManager,
  PassthroughTransactionManager,
  PrismaTransactionManager,
} from './shared/database/transaction';
import type { IEmailSender } from './shared/email/email.types';
import { createErrorHandler, notFoundHandler } from './shared/middleware/errorHandler';
import { createAuthRateLimiter, type AuthRateLimitOptions } from './shared/middleware/rateLimit';
import {
  createRequireAdminMiddleware,
  createRequireAuthMiddleware,
} from './shared/middleware/userContext';

export interface AppDependencies {
  healthRepository?: IHealthRepository;
  authRepository?: IAuthRepository;
  googleIdTokenValidator?: IGoogleIdTokenValidator;
  adminRepository?: IAdminRepository;
  errorLogRepository?: IErrorLogRepository;
  auditLogRepository?: IAuditLogRepository;
  emailSender?: IEmailSender;
  scheduleRepository?: IWorkScheduleRepository;
  sessionRepository?: IWorkSessionRepository;
  snackBreakRepository?: ISnackBreakRepository;
  timeOffRepository?: ITimeOffRepository;
  resolveTestUserId?: () => Promise<string>;
  resolveTestUserRules?: () => Promise<number>;
  rateLimitOptions?: AuthRateLimitOptions;
  transactionManager?: ITransactionManager;
}

export function createApp(deps: AppDependencies = {}): Express {
  const app = express();
  app.set('trust proxy', env.trustProxy);

  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigin,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  const authRepository = deps.authRepository ?? new AuthRepository();
  const requireAuth = createRequireAuthMiddleware(authRepository, deps.resolveTestUserId);
  const requireAdmin = createRequireAdminMiddleware(authRepository, deps.resolveTestUserRules);
  const hasMockedRepositories = Boolean(
    deps.authRepository ||
      deps.sessionRepository ||
      deps.snackBreakRepository ||
      deps.timeOffRepository ||
      deps.auditLogRepository,
  );
  const transactionManager =
    deps.transactionManager ??
    (hasMockedRepositories ? new PassthroughTransactionManager() : new PrismaTransactionManager());

  const resolvedRateLimitOptions: AuthRateLimitOptions | undefined =
    deps.rateLimitOptions ?? (env.disableRateLimit ? { disabled: true } : undefined);

  const apiRateLimiter = createAuthRateLimiter({
    windowMs: 60_000,
    limit: 120,
    ...resolvedRateLimitOptions,
  });

  app.use('/api/health', createHealthRouter(deps.healthRepository));
  app.use(
    '/api/auth',
    createAuthRouter({
      authRepository,
      emailSender: deps.emailSender,
      googleIdTokenValidator: deps.googleIdTokenValidator,
      auditLogRepository: deps.auditLogRepository,
      transactionManager,
      requireAuth,
      rateLimitOptions: resolvedRateLimitOptions,
    }),
  );

  app.use('/api/schedule', apiRateLimiter, requireAuth, createScheduleRouter(deps.scheduleRepository));
  app.use(
    '/api/sessions/:workDate/snack-breaks',
    apiRateLimiter,
    requireAuth,
    createSessionSnackBreaksRouter(
      deps.snackBreakRepository,
      deps.sessionRepository,
      deps.scheduleRepository,
      deps.auditLogRepository,
      transactionManager,
    ),
  );
  app.use(
    '/api/sessions/:workDate/time-off',
    apiRateLimiter,
    requireAuth,
    createSessionTimeOffRouter(
      deps.timeOffRepository,
      deps.sessionRepository,
      deps.auditLogRepository,
      transactionManager,
    ),
  );
  app.use(
    '/api/sessions',
    apiRateLimiter,
    requireAuth,
    createSessionsRouter(
      deps.sessionRepository,
      deps.scheduleRepository,
      deps.auditLogRepository,
      transactionManager,
    ),
  );
  app.use(
    '/api/snack-breaks',
    apiRateLimiter,
    requireAuth,
    createSnackBreaksRouter(
      deps.snackBreakRepository,
      deps.sessionRepository,
      deps.scheduleRepository,
      deps.auditLogRepository,
      transactionManager,
    ),
  );
  app.use(
    '/api/time-off',
    apiRateLimiter,
    requireAuth,
    createTimeOffRouter(
      deps.timeOffRepository,
      deps.sessionRepository,
      deps.auditLogRepository,
      transactionManager,
    ),
  );
  app.use(
    '/api/reports',
    apiRateLimiter,
    requireAuth,
    createReportsRouter(deps.sessionRepository, deps.scheduleRepository),
  );
  app.use(
    '/api/admin',
    apiRateLimiter,
    requireAuth,
    requireAdmin,
    createAdminRouter(deps.adminRepository, deps.errorLogRepository),
  );

  app.use(notFoundHandler);
  app.use(createErrorHandler(deps.errorLogRepository));

  return app;
}
