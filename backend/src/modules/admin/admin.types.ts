import type { ErrorLog } from '@prisma/client';

export interface AdminUserRecord {
  id: string;
  name: string;
  email: string;
  rules: number;
  createdAt: Date;
  lastLoginAt: Date | null;
}

export interface AdminUserDto {
  id: string;
  name: string;
  email: string;
  rules: number;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface AdminErrorLogDto {
  id: string;
  userId: string | null;
  userEmail: string | null;
  method: string;
  path: string;
  statusCode: number;
  errorCode: string | null;
  message: string;
  stackTrace: string | null;
  requestContext: unknown;
  createdAt: string;
}

export interface ListErrorLogsQuery {
  date?: unknown;
  from?: unknown;
  to?: unknown;
  limit?: unknown;
}

export function toAdminUserDto(user: AdminUserRecord): AdminUserDto {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    rules: user.rules,
    createdAt: user.createdAt.toISOString(),
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
  };
}

export function toAdminErrorLogDto(log: ErrorLog): AdminErrorLogDto {
  return {
    id: log.id,
    userId: log.userId,
    userEmail: log.userEmail,
    method: log.method,
    path: log.path,
    statusCode: log.statusCode,
    errorCode: log.errorCode,
    message: log.message,
    stackTrace: log.stackTrace,
    requestContext: log.requestContext,
    createdAt: log.createdAt.toISOString(),
  };
}
