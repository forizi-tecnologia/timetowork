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
  ) {}

  async create(
    userId: string,
    rawDate: string,
    payload: CreateTimeOffRequest,
  ): Promise<TimeOffEntryDto> {
    const workDate = parseWorkDate(rawDate);
    const startTime = parseRequiredTimestamp(payload.startTime, 'Time off start time');
    const endTime = parseRequiredTimestamp(payload.endTime, 'Time off end time');

    const session = await this.sessionRepository.findByUserAndDate(userId, workDate);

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

    const reason = normalizeReason(payload.reason);

    const created = await this.timeOffRepository.create({
      workSessionId: session.id,
      userId,
      startTime,
      endTime,
      reason,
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

    const existing = await this.timeOffRepository.findByIdForUser(entryId, userId);

    if (!existing)
      throw new NotFoundError('Time off entry not found.', 'TIME_OFF_NOT_FOUND');

    const startTime = parseRequiredTimestamp(payload.startTime, 'Time off start time');
    const endTime = parseRequiredTimestamp(payload.endTime, 'Time off end time');
    const session = existing.workSession;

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

    const updated = await this.timeOffRepository.update(existing.id, {
      startTime,
      endTime,
      reason,
    });

    if (existing.snackBreakEntryId) {
      await this.auditLogRepository.create({
        userId,
        entityType: 'TIME_OFF',
        entityId: existing.id,
        action: 'UPDATE',
        beforeData: { ...toTimeOffEntryDto(existing) },
        afterData: { ...toTimeOffEntryDto(updated) },
      });
    }

    return toTimeOffEntryDto(updated);
  }

  async remove(userId: string, entryId: string): Promise<void> {
    if (!UUID_PATTERN.test(entryId))
      throw new NotFoundError('Time off entry not found.', 'TIME_OFF_NOT_FOUND');

    const existing = await this.timeOffRepository.findByIdForUser(entryId, userId);

    if (!existing)
      throw new NotFoundError('Time off entry not found.', 'TIME_OFF_NOT_FOUND');

    await this.timeOffRepository.deleteById(existing.id);

    if (existing.snackBreakEntryId) {
      await this.auditLogRepository.create({
        userId,
        entityType: 'TIME_OFF',
        entityId: existing.id,
        action: 'DELETE',
        beforeData: { ...toTimeOffEntryDto(existing) },
        afterData: null,
      });
    }
  }
}
