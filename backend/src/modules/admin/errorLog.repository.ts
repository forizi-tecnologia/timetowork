import { Prisma, type ErrorLog } from '@prisma/client';
import { prisma } from '../../shared/database/prisma';

export const DEFAULT_ERROR_LOG_LIMIT = 100;
export const MAX_ERROR_LOG_LIMIT = 500;
const MIN_ERROR_LOG_LIMIT = 1;

export interface CreateErrorLogInput {
  userId: string | null;
  userEmail: string | null;
  method: string;
  path: string;
  statusCode: number;
  errorCode: string | null;
  message: string;
  stackTrace: string | null;
  requestContext: Record<string, unknown> | null;
}

export interface ErrorLogFilter {
  from?: Date;
  to?: Date;
  limit?: number;
}

export interface IErrorLogRepository {
  create(data: CreateErrorLogInput): Promise<void>;
  findMany(filter: ErrorLogFilter): Promise<ErrorLog[]>;
}

function clampLimit(limit?: number): number {
  if (limit === undefined || !Number.isFinite(limit)) return DEFAULT_ERROR_LOG_LIMIT;

  return Math.min(Math.max(Math.trunc(limit), MIN_ERROR_LOG_LIMIT), MAX_ERROR_LOG_LIMIT);
}

export class ErrorLogRepository implements IErrorLogRepository {
  async create(data: CreateErrorLogInput): Promise<void> {
    await prisma.errorLog.create({
      data: {
        userId: data.userId,
        userEmail: data.userEmail,
        method: data.method,
        path: data.path,
        statusCode: data.statusCode,
        errorCode: data.errorCode,
        message: data.message,
        stackTrace: data.stackTrace,
        requestContext:
          data.requestContext === null
            ? Prisma.DbNull
            : (data.requestContext as Prisma.InputJsonValue),
      },
    });
  }

  async findMany(filter: ErrorLogFilter): Promise<ErrorLog[]> {
    const createdAtFilter: Prisma.DateTimeFilter = {};

    if (filter.from) createdAtFilter.gte = filter.from;

    if (filter.to) createdAtFilter.lte = filter.to;

    const hasDateFilter = Boolean(filter.from || filter.to);

    return prisma.errorLog.findMany({
      where: hasDateFilter ? { createdAt: createdAtFilter } : undefined,
      orderBy: { createdAt: 'desc' },
      take: clampLimit(filter.limit),
    });
  }
}
