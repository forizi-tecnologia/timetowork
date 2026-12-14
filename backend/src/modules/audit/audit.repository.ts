import { Prisma } from '@prisma/client';
import { prisma } from '../../shared/database/prisma';

const SENSITIVE_AUDIT_KEYS = new Set([
  'passwordhash',
  'password',
  'tokenhash',
  'token',
  'accesstoken',
  'refreshtoken',
  'resettoken',
  'secret',
]);

const PROTOTYPE_POLLUTION_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeAuditValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeAuditValue);

  if (value instanceof Date) return value.toISOString();

  if (value !== null && typeof value === 'object') {
    const sanitized: Record<string, unknown> = {};

    for (const [key, val] of Object.entries(value)) {
      if (PROTOTYPE_POLLUTION_KEYS.has(key) || SENSITIVE_AUDIT_KEYS.has(key.toLowerCase()))
        continue;

      Object.defineProperty(sanitized, key, {
        value: sanitizeAuditValue(val),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }

    return sanitized;
  }

  return value;
}

function toAuditJson(
  data: Record<string, unknown> | null | undefined,
): Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput | undefined {
  if (data === undefined) return undefined;

  if (data === null) return Prisma.DbNull;

  return sanitizeAuditValue(data) as Prisma.InputJsonValue;
}

export interface CreateAuditLogData {
  userId: string;
  entityType: string;
  entityId: string;
  action: string;
  beforeData?: Record<string, unknown> | null;
  afterData?: Record<string, unknown> | null;
}

export interface IAuditLogRepository {
  create(data: CreateAuditLogData, tx?: Prisma.TransactionClient): Promise<void>;
}

export class AuditLogRepository implements IAuditLogRepository {
  async create(data: CreateAuditLogData, tx?: Prisma.TransactionClient): Promise<void> {
    const client = tx ?? prisma;

    await client.auditLog.create({
      data: {
        userId: data.userId,
        entityType: data.entityType,
        entityId: data.entityId,
        action: data.action,
        beforeData: toAuditJson(data.beforeData),
        afterData: toAuditJson(data.afterData),
      },
    });
  }
}
