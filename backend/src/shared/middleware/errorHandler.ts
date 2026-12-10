import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';
import { logger } from '../utils/logger';

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({
    message: 'Route not found.',
    code: 'ROUTE_NOT_FOUND',
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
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
}
