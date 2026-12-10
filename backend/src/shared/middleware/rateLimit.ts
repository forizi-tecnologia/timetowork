import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { TooManyRequestsError } from '../errors/AppError';

export interface AuthRateLimitOptions {
  windowMs?: number;
  limit?: number;
  disabled?: boolean;
}

const DEFAULT_WINDOW_MS = 15 * 60 * 1000;
const DEFAULT_MAX_REQUESTS = 20;

export function createAuthRateLimiter(options: AuthRateLimitOptions = {}): RequestHandler {
  if (options.disabled) {
    return (_req: Request, _res: Response, next: NextFunction): void => {
      next();
    };
  }

  return rateLimit({
    windowMs: options.windowMs ?? DEFAULT_WINDOW_MS,
    limit: options.limit ?? DEFAULT_MAX_REQUESTS,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req: Request, _res: Response, next: NextFunction): void => {
      next(new TooManyRequestsError());
    },
  });
}
