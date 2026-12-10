import { Router, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import type { IEmailSender } from '../../shared/email/email.types';
import { SmtpEmailSender } from '../../shared/email/smtpEmailSender';
import { createAuthRateLimiter, type AuthRateLimitOptions } from '../../shared/middleware/rateLimit';
import { AuthController } from './auth.controller';
import { AuthRepository, type IAuthRepository } from './auth.repository';
import { AuthService } from './auth.service';

export interface AuthRouterOptions {
  authRepository?: IAuthRepository;
  emailSender?: IEmailSender;
  requireAuth: RequestHandler;
  rateLimitOptions?: AuthRateLimitOptions;
}

const STRICT_MUTATION_LIMIT = 10;
const AUTH_ACTION_LIMIT = 20;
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
  const authService = new AuthService(authRepository, emailSender);
  const controller = new AuthController(authService);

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

  return router;
}
