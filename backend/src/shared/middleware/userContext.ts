import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../database/prisma';
import { UnauthorizedError } from '../errors/AppError';

export const PERSONAL_DEFAULT_EMAIL = 'local@timetowork.app';
const SESSION_COOKIE_NAME = 'ttw_session';

declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function resolvePersonalDefaultUserId(): Promise<string> {
  const existing = await prisma.user.findUnique({
    where: { email: PERSONAL_DEFAULT_EMAIL },
    select: { id: true },
  });

  if (existing) return existing.id;

  const placeholderHash = crypto.randomBytes(32).toString('hex');
  const created = await prisma.user.upsert({
    where: { email: PERSONAL_DEFAULT_EMAIL },
    update: {},
    create: {
      email: PERSONAL_DEFAULT_EMAIL,
      name: 'Personal Workspace',
      passwordHash: placeholderHash,
      workSchedule: {
        create: {},
      },
    },
    select: { id: true },
  });

  return created.id;
}

export function createUserContextMiddleware(
  resolveDefaultUser: () => Promise<string> = resolvePersonalDefaultUserId,
) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawToken = req.cookies?.[SESSION_COOKIE_NAME];

      if (typeof rawToken === 'string' && rawToken.length > 0) {
        const tokenHash = hashSessionToken(rawToken);
        const session = await prisma.session.findUnique({
          where: { tokenHash },
          select: { userId: true, expiresAt: true },
        });

        if (session && session.expiresAt.getTime() > Date.now()) {
          req.userId = session.userId;
          next();
          return;
        }
      }

      req.userId = await resolveDefaultUser();
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireUserId(req: Request): string {
  if (!req.userId) {
    throw new UnauthorizedError('Authentication required.');
  }
  return req.userId;
}
