import {
  type ITransactionManager,
  PrismaTransactionManager,
} from '../../shared/database/transaction';
import { NotFoundError, ValidationError } from '../../shared/errors/AppError';
import {
  TIME_OFF_REASON_MAX_LENGTH,
  parseRequiredTimestamp,
  parseWorkDate,
  validateTimeOffBounds,
} from '../../shared/utils/workTimeRules';
import { AuditLogRepository, type IAuditLogRepository } from '../audit/audit.repository';
import type { IWorkSessionRepository } from '../sessions/sessions.repository';
import { toTimeOffEntryDto, type TimeOffEntryDto } from '../sessions/sessions.types';
import type { ITimeOffRepository } from './time-off.repository';
import type { CreateTimeOffRequest } from './time-off.types';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeReason(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;

  if (typeof raw !== 'string')
    throw new ValidationError('Time off reason must be text.', 'TIME_OFF_INVALID_REASON');

  const trimmed = raw.trim();

  if (trimmed.length === 0) return null;

  if (trimmed.length > TIME_OFF_REASON_MAX_LENGTH)
    throw new ValidationError(
      `Time off reason must be at most ${TIME_OFF_REASON_MAX_LENGTH} characters.`,
      'TIME_OFF_REASON_TOO_LONG',
    );

  return trimmed;
}

export class TimeOffService {
  constructor(
    private readonly timeOffRepository: ITimeOffRepository,
    private readonly sessionRepository: IWorkSessionRepository,
    private readonly auditLogRepository: IAuditLogRepository = new AuditLogRepository(),
    private readonly transactionManager: ITransactionManager = new PrismaTransactionManager(),
  ) {}

  async create(
    userId: string,
    rawDate: string,
    payload: CreateTimeOffRequest,
  ): Promise<TimeOffEntryDto> {
    const workDate = parseWorkDate(rawDate);
    const startTime = parseRequiredTimestamp(payload.startTime, 'Time off start time', workDate);
    const endTime = parseRequiredTimestamp(payload.endTime, 'Time off end time', workDate);
    const reason = normalizeReason(payload.reason);

    const created = await this.transactionManager.run(async tx => {
      const session = tx
        ? await this.sessionRepository.findByUserAndDate(userId, workDate, tx)
        : await this.sessionRepository.findByUserAndDate(userId, workDate);

      if (!session || !session.startTime)
        throw new ValidationError(
          'Register your workday start time before adding time off.',
          'TIME_OFF_WORK_START_REQUIRED',
        );

      validateTimeOffBounds(
        { startTime, endTime },
        {
          startTime: session.startTime,
          lunchTime: session.lunchTime,
          returnTime: session.returnTime,
          endTime: session.endTime,
        },
        session.timeOffs,
      );

      const createData = {
        workSessionId: session.id,
        userId,
        startTime,
        endTime,
        reason,
      };

      return tx
        ? this.timeOffRepository.create(createData, tx)
        : this.timeOffRepository.create(createData);
    });

    return toTimeOffEntryDto(created);
  }

  async update(
    userId: string,
    entryId: string,
    payload: CreateTimeOffRequest,
  ): Promise<TimeOffEntryDto> {
    if (!UUID_PATTERN.test(entryId))
      throw new NotFoundError('Time off entry not found.', 'TIME_OFF_NOT_FOUND');

    return this.transactionManager.run(async tx => {
      const existing = tx
        ? await this.timeOffRepository.findByIdForUser(entryId, userId, tx)
        : await this.timeOffRepository.findByIdForUser(entryId, userId);

      if (!existing)
        throw new NotFoundError('Time off entry not found.', 'TIME_OFF_NOT_FOUND');

      const session = existing.workSession;
      const startTime = parseRequiredTimestamp(
        payload.startTime,
        'Time off start time',
        session.workDate,
      );
      const endTime = parseRequiredTimestamp(
        payload.endTime,
        'Time off end time',
        session.workDate,
      );

      validateTimeOffBounds(
        { id: existing.id, startTime, endTime },
        {
          startTime: session.startTime,
          lunchTime: session.lunchTime,
          returnTime: session.returnTime,
          endTime: session.endTime,
        },
        session.timeOffs,
      );

      const reason = normalizeReason(payload.reason);
      const updateData = { startTime, endTime, reason };

      const updated = tx
        ? await this.timeOffRepository.update(existing.id, userId, updateData, tx)
        : await this.timeOffRepository.update(existing.id, userId, updateData);

      if (!updated)
        throw new NotFoundError('Time off entry not found.', 'TIME_OFF_NOT_FOUND');

      if (existing.snackBreakEntryId) {
        const auditData = {
          userId,
          entityType: 'TIME_OFF',
          entityId: existing.id,
          action: 'UPDATE',
          beforeData: { ...toTimeOffEntryDto(existing) },
          afterData: { ...toTimeOffEntryDto(updated) },
        };

        if (tx) await this.auditLogRepository.create(auditData, tx);
        else await this.auditLogRepository.create(auditData);
      }

      return toTimeOffEntryDto(updated);
    });
  }

  async remove(userId: string, entryId: string): Promise<void> {
    if (!UUID_PATTERN.test(entryId))
      throw new NotFoundError('Time off entry not found.', 'TIME_OFF_NOT_FOUND');

    await this.transactionManager.run(async tx => {
      const existing = tx
        ? await this.timeOffRepository.findByIdForUser(entryId, userId, tx)
        : await this.timeOffRepository.findByIdForUser(entryId, userId);

      if (!existing)
        throw new NotFoundError('Time off entry not found.', 'TIME_OFF_NOT_FOUND');

      if (tx) await this.timeOffRepository.deleteById(existing.id, userId, tx);
      else await this.timeOffRepository.deleteById(existing.id, userId);

      if (existing.snackBreakEntryId) {
        const auditData = {
          userId,
          entityType: 'TIME_OFF',
          entityId: existing.id,
          action: 'DELETE',
          beforeData: { ...toTimeOffEntryDto(existing) },
          afterData: null,
        };

        if (tx) await this.auditLogRepository.create(auditData, tx);
        else await this.auditLogRepository.create(auditData);
      }
    });
  }
}
