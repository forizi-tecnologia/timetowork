import crypto from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { IAuthRepository } from '../../modules/auth/auth.repository';
import { env } from '../config/env';
import { ForbiddenError, UnauthorizedError } from '../errors/AppError';

export const SESSION_COOKIE_NAME = 'ttw_session';
export const ADMIN_RULE_VALUE = 1;

declare global {
  namespace Express {
    interface Request {
      userId?: string;
      userEmail?: string;
      userRules?: number;
    }
  }
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createRequireAuthMiddleware(
  authRepository: IAuthRepository,
  resolveTestUserId?: () => Promise<string>,
): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawToken = req.cookies?.[SESSION_COOKIE_NAME];

      if (typeof rawToken === 'string' && rawToken.length > 0) {
        const tokenHash = hashSessionToken(rawToken);
        const session = await authRepository.findActiveSessionByTokenHash(tokenHash);

        if (session && session.expiresAt.getTime() > Date.now()) {
          req.userId = session.userId;
          req.userEmail = session.user.email;
          req.userRules = session.user.rules;
          next();
          return;
        }
      }

      if (resolveTestUserId && env.nodeEnv === 'test') {
        req.userId = await resolveTestUserId();
        next();
        return;
      }

      next(new UnauthorizedError('Authentication required.', 'UNAUTHORIZED'));
    } catch (error) {
      next(error);
    }
  };
}

export function createRequireAdminMiddleware(
  authRepository: IAuthRepository,
  resolveTestUserRules?: () => Promise<number>,
): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.userId) {
        next(new UnauthorizedError('Authentication required.', 'UNAUTHORIZED'));
        return;
      }

      let rules = req.userRules;

      if (rules === undefined && resolveTestUserRules && env.nodeEnv === 'test')
        rules = await resolveTestUserRules();

      if (rules === undefined) {
        const user = await authRepository.findUserById(req.userId);

        if (!user) {
          next(new UnauthorizedError('Authentication required.', 'UNAUTHORIZED'));
          return;
        }

        req.userEmail = req.userEmail ?? user.email;
        req.userRules = user.rules;
        rules = user.rules;
      }

      if (rules !== ADMIN_RULE_VALUE) {
        next(new ForbiddenError('Admin access required.', 'ADMIN_FORBIDDEN'));
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireUserId(req: Request): string {
  if (!req.userId)
    throw new UnauthorizedError('Authentication required.', 'UNAUTHORIZED');

  return req.userId;
}
