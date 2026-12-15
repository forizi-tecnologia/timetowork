import crypto from 'node:crypto';
import { env } from '../../shared/config/env';

export const BCRYPT_COST = 12;

export function hashOpaqueToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function preHashPassword(password: string): string {
  return crypto.createHash('sha256').update(password, 'utf8').digest('base64');
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function getSessionExpiryDate(): Date {
  const ttlMs = env.sessionTtlDays * 24 * 60 * 60 * 1000;
  return new Date(Date.now() + ttlMs);
}

export function isUniqueConstraintError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;

  const code = 'code' in error ? error.code : undefined;
  return code === 'P2002';
}
