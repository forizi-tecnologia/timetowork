import { Router, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import {
  type ITransactionManager,
  PassthroughTransactionManager,
  PrismaTransactionManager,
} from '../../shared/database/transaction';
import type { IEmailSender } from '../../shared/email/email.types';
import { SmtpEmailSender } from '../../shared/email/smtpEmailSender';
import { createAuthRateLimiter, type AuthRateLimitOptions } from '../../shared/middleware/rateLimit';
import { AuditLogRepository, type IAuditLogRepository } from '../audit/audit.repository';
import { AuthController } from './auth.controller';
import { AuthRepository, type IAuthRepository } from './auth.repository';
import { AuthService } from './auth.service';
import { GoogleAuthService } from './googleAuth.service';
import { GoogleIdTokenValidator, type IGoogleIdTokenValidator } from './googleIdTokenValidator';

export interface AuthRouterOptions {
  authRepository?: IAuthRepository;
  emailSender?: IEmailSender;
  googleIdTokenValidator?: IGoogleIdTokenValidator;
  auditLogRepository?: IAuditLogRepository;
  transactionManager?: ITransactionManager;
  requireAuth: RequestHandler;
  rateLimitOptions?: AuthRateLimitOptions;
}

const STRICT_MUTATION_LIMIT = 10;
const AUTH_ACTION_LIMIT = 20;
const GOOGLE_NONCE_LIMIT = 60;
const SESSION_READ_LIMIT = 120;

function withEndpointLimit(
  baseOptions: AuthRateLimitOptions | undefined,
  defaultLimit: number,
): AuthRateLimitOptions {
  return {
    ...baseOptions,
    limit: baseOptions?.limit ?? defaultLimit,
  };
}

function setNoStoreHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Cache-Control', 'no-store');
  next();
}

export function createAuthRouter(options: AuthRouterOptions): Router {
  const router = Router();
  const authRepository = options.authRepository ?? new AuthRepository();
  const emailSender = options.emailSender ?? new SmtpEmailSender();
  const googleIdTokenValidator = options.googleIdTokenValidator ?? new GoogleIdTokenValidator();
  const auditLogRepository = options.auditLogRepository ?? new AuditLogRepository();
  const transactionManager =
    options.transactionManager ??
    (options.authRepository ? new PassthroughTransactionManager() : new PrismaTransactionManager());
  const authService = new AuthService(authRepository, emailSender, transactionManager);
  const googleAuthService = new GoogleAuthService(
    authRepository,
    googleIdTokenValidator,
    emailSender,
    auditLogRepository,
    transactionManager,
  );
  const controller = new AuthController(authService, googleAuthService);

  const registerLimiter = createAuthRateLimiter(
    withEndpointLimit(options.rateLimitOptions, STRICT_MUTATION_LIMIT),
  );
  const forgotPasswordLimiter = createAuthRateLimiter(
    withEndpointLimit(options.rateLimitOptions, STRICT_MUTATION_LIMIT),
  );
  const loginLimiter = createAuthRateLimiter(
    withEndpointLimit(options.rateLimitOptions, AUTH_ACTION_LIMIT),
  );
  const validateResetLimiter = createAuthRateLimiter(
    withEndpointLimit(options.rateLimitOptions, AUTH_ACTION_LIMIT),
  );
  const resetPasswordLimiter = createAuthRateLimiter(
    withEndpointLimit(options.rateLimitOptions, AUTH_ACTION_LIMIT),
  );
  const sessionReadLimiter = createAuthRateLimiter(
    withEndpointLimit(options.rateLimitOptions, SESSION_READ_LIMIT),
  );
  const deleteAccountLimiter = createAuthRateLimiter(
    withEndpointLimit(options.rateLimitOptions, STRICT_MUTATION_LIMIT),
  );
  const googleNonceLimiter = createAuthRateLimiter(
    withEndpointLimit(options.rateLimitOptions, GOOGLE_NONCE_LIMIT),
  );
  const strictLimiter = createAuthRateLimiter(
    withEndpointLimit(options.rateLimitOptions, STRICT_MUTATION_LIMIT),
  );

  router.use(setNoStoreHeaders);

  router.post('/register', registerLimiter, controller.register);
  router.post('/login', loginLimiter, controller.login);
  router.post('/logout', sessionReadLimiter, controller.logout);
  router.get('/me', sessionReadLimiter, options.requireAuth, controller.me);
  router.patch('/profile', sessionReadLimiter, options.requireAuth, controller.updateProfile);
  router.patch('/password', resetPasswordLimiter, options.requireAuth, controller.updatePassword);
  router.delete('/account', deleteAccountLimiter, options.requireAuth, controller.deleteAccount);
  router.post('/forgot-password', forgotPasswordLimiter, controller.forgotPassword);
  router.get('/reset-password/validate', validateResetLimiter, controller.validateResetToken);
  router.post('/reset-password', resetPasswordLimiter, controller.resetPassword);

  router.get('/google/config', sessionReadLimiter, controller.googleConfig);
  router.post('/google/nonce', googleNonceLimiter, controller.googleNonce);
  router.post('/google', loginLimiter, controller.googleLogin);
  router.post(
    '/google/link/preview',
    loginLimiter,
    options.requireAuth,
    controller.googleLinkPreview,
  );
  router.post('/google/link', loginLimiter, options.requireAuth, controller.googleLink);
  router.post('/google/unlink', strictLimiter, options.requireAuth, controller.googleUnlink);

  return router;
}
