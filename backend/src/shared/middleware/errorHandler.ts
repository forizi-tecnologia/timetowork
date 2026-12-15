import type { ErrorRequestHandler, NextFunction, Request, Response } from 'express';
import {
  ErrorLogRepository,
  type IErrorLogRepository,
} from '../../modules/admin/errorLog.repository';
import { env } from '../config/env';
import { AppError } from '../errors/AppError';
import { logger } from '../utils/logger';

const SENSITIVE_KEY_PATTERN =
  /password|confirmPassword|token|secret|authorization|cookie|hash|credential|nonce/i;
const REDACTED_VALUE = '[REDACTED]';
const MAX_CONTEXT_STRING_LENGTH = 500;
const MAX_CONTEXT_DEPTH = 5;
const MAX_ARRAY_ITEMS = 50;
const MAX_EMAIL_LENGTH = 254;
const MAX_METHOD_LENGTH = 16;
const MAX_PATH_LENGTH = 500;
const MAX_ERROR_CODE_LENGTH = 80;
const AUTH_ME_PATH = '/api/auth/me';

function hasNonEmptyEntries(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0;

  if (typeof value === 'object' && value !== null) return Object.keys(value).length > 0;

  return value !== undefined && value !== null && value !== '';
}

function sanitizeValue(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (value === null || value === undefined) return value;

  if (typeof value === 'string')
    return value.length > MAX_CONTEXT_STRING_LENGTH
      ? `${value.slice(0, MAX_CONTEXT_STRING_LENGTH)}...[truncated]`
      : value;

  if (typeof value === 'number' || typeof value === 'boolean') return value;

  if (typeof value === 'bigint') return value.toString();

  if (typeof value !== 'object') return String(value);

  if (value instanceof Date) return value.toISOString();

  if (depth >= MAX_CONTEXT_DEPTH) return '[TRUNCATED]';

  if (seen.has(value)) return '[CIRCULAR]';

  seen.add(value);

  if (Array.isArray(value)) {
    const mapped = value
      .slice(0, MAX_ARRAY_ITEMS)
      .map(item => sanitizeValue(item, depth + 1, seen));
    seen.delete(value);
    return mapped;
  }

  const sanitized: Record<string, unknown> = {};

  for (const [key, entryValue] of Object.entries(value))
    sanitized[key] = SENSITIVE_KEY_PATTERN.test(key)
      ? REDACTED_VALUE
      : sanitizeValue(entryValue, depth + 1, seen);

  seen.delete(value);
  return sanitized;
}

export function sanitizeRequestContext(req: Request): Record<string, unknown> | null {
  const seen = new WeakSet<object>();
  const context: Record<string, unknown> = {};

  if (hasNonEmptyEntries(req.query)) context.query = sanitizeValue(req.query, 0, seen);

  if (hasNonEmptyEntries(req.params)) context.params = sanitizeValue(req.params, 0, seen);

  if (hasNonEmptyEntries(req.body)) context.body = sanitizeValue(req.body, 0, seen);

  if (Object.keys(context).length === 0) return null;

  return context;
}

export function resolveErrorUserEmail(req: Request): string | null {
  if (typeof req.userEmail === 'string' && req.userEmail.trim().length > 0)
    return req.userEmail.trim().toLowerCase().slice(0, MAX_EMAIL_LENGTH);

  if (req.body && typeof req.body === 'object' && 'email' in req.body) {
    const rawEmail = (req.body as { email?: unknown }).email;

    if (typeof rawEmail === 'string') {
      const normalized = rawEmail.trim().toLowerCase().slice(0, MAX_EMAIL_LENGTH);
      return normalized.length > 0 ? normalized : null;
    }
  }

  return null;
}

function getRequestPathWithoutQuery(req: Request): string {
  const rawPath = req.originalUrl || req.url || '/';
  return rawPath.split('?')[0];
}

function shouldSkipErrorPersistence(err: unknown, req: Request): boolean {
  return (
    req.method === 'GET' &&
    getRequestPathWithoutQuery(req) === AUTH_ME_PATH &&
    err instanceof AppError &&
    err.code === 'UNAUTHORIZED'
  );
}

function extractPrismaOrErrorCode(err: unknown): string | null {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const rawCode = (err as { code?: unknown }).code;

    if (typeof rawCode === 'string' && rawCode.trim().length > 0)
      return rawCode.trim().slice(0, MAX_ERROR_CODE_LENGTH);
  }

  return null;
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({
    message: 'Route not found.',
    code: 'ROUTE_NOT_FOUND',
  });
}

export function createErrorHandler(
  errorLogRepository?: IErrorLogRepository,
): ErrorRequestHandler {
  const resolvedRepo =
    errorLogRepository ?? (env.nodeEnv === 'test' ? null : new ErrorLogRepository());

  return (err: unknown, req: Request, res: Response, _next: NextFunction): void => {
    const isAppError = err instanceof AppError;
    const statusCode = isAppError ? err.statusCode : 500;
    const errorCode = isAppError ? err.code : extractPrismaOrErrorCode(err);
    const message =
      err instanceof Error ? err.message : 'An unexpected server error occurred.';
    const stackTrace = err instanceof Error ? (err.stack ?? null) : null;

    if (resolvedRepo && !shouldSkipErrorPersistence(err, req)) {
      void resolvedRepo
        .create({
          userId: req.userId ?? null,
          userEmail: resolveErrorUserEmail(req),
          method: (req.method || 'UNKNOWN').slice(0, MAX_METHOD_LENGTH),
          path: getRequestPathWithoutQuery(req).slice(0, MAX_PATH_LENGTH),
          statusCode,
          errorCode: errorCode ? errorCode.slice(0, MAX_ERROR_CODE_LENGTH) : null,
          message,
          stackTrace,
          requestContext: sanitizeRequestContext(req),
        })
        .catch((logErr: unknown) => {
          logger.error('Failed to persist error log', {
            reason: logErr instanceof Error ? logErr.message : 'Unknown error',
          });
        });
    }

    if (isAppError) {
      res.status(err.statusCode).json({
        message: err.message,
        code: err.code,
        ...(err.params ? { params: err.params } : {}),
      });
      return;
    }

    logger.error('Unhandled request error', {
      error: err instanceof Error ? err.message : 'Unknown error',
    });

    res.status(500).json({
      message: 'An unexpected server error occurred.',
      code: 'INTERNAL_SERVER_ERROR',
    });
  };
}

export const errorHandler = createErrorHandler();
