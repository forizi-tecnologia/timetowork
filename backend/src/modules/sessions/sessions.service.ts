import { SnackPeriod } from '@prisma/client';
import {
  type ITransactionManager,
  PrismaTransactionManager,
} from '../../shared/database/transaction';
import { NotFoundError, ValidationError } from '../../shared/errors/AppError';
import {
  DEFAULT_EXPECTED_DAILY_MINUTES,
  DEFAULT_MIN_LUNCH_MINUTES,
  DEFAULT_TOLERANCE_MINUTES,
  SESSION_NOTES_MAX_LENGTH,
  WORK_EVENT_ORDER,
  calculateDayAdjustedBalanceMinutes,
  formatWorkDate,
  parseMonthRange,
  parseOptionalTimestamp,
  parseWorkDate,
  validateChronologicalEvents,
  validateSnackBreakBounds,
  validateTimeOffBounds,
  type ChronologicalEvents,
  type WorkEventKey,
} from '../../shared/utils/workTimeRules';
import { AuditLogRepository, type IAuditLogRepository } from '../audit/audit.repository';
import type { IWorkScheduleRepository } from '../schedules/schedules.repository';
import type { IWorkSessionRepository, SaveWorkSessionData } from './sessions.repository';
import {
  emptyWorkSessionDto,
  toSnackBreakEntryDto,
  toTimeOffEntryDto,
  toWorkSessionDto,
  type AutoEndReconcileResponse,
  type UpsertWorkSessionRequest,
  type WorkBalanceDto,
  type WorkSessionDto,
  type WorkSessionWithTimeOffs,
} from './sessions.types';

const DEFAULT_WORKING_DAYS = [1, 2, 3, 4, 5];
const DEFAULT_TIMEZONE = 'America/Sao_Paulo';
const MS_PER_MINUTE = 60_000;

function isValidEventKey(raw: string): raw is WorkEventKey {
  return WORK_EVENT_ORDER.includes(raw as WorkEventKey);
}

function getIsoWeekday(utcDate: Date): number {
  const day = utcDate.getUTCDay();
  return day === 0 ? 7 : day;
}

function formatYmdInTimezone(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  }
}

function computeAutoEndTime(
  session: WorkSessionWithTimeOffs,
  expectedDailyMinutes: number,
  minLunchMinutes: number,
): Date | null {
  if (!session.startTime || !session.lunchTime || !session.returnTime) return null;

  const lunchMs = Math.max(
    minLunchMinutes * MS_PER_MINUTE,
    session.returnTime.getTime() - session.lunchTime.getTime(),
  );

  let timeOffMs = 0;
  let maxTimeOffEndMs = 0;

  for (const entry of session.timeOffs) {
    const endMs = entry.endTime.getTime();
    timeOffMs += Math.max(0, endMs - entry.startTime.getTime());

    if (endMs > maxTimeOffEndMs) maxTimeOffEndMs = endMs;
  }

  let maxSnackEndMs = 0;

  for (const snack of session.snackBreaks ?? [])
    if (snack.endTime) maxSnackEndMs = Math.max(maxSnackEndMs, snack.endTime.getTime());

  const expectedFinishMs =
    session.startTime.getTime() + expectedDailyMinutes * MS_PER_MINUTE + lunchMs + timeOffMs;
  const safeFloorMs = Math.max(
    session.returnTime.getTime() + MS_PER_MINUTE,
    maxTimeOffEndMs,
    maxSnackEndMs,
  );
  const hasValidActivity =
    session.lastActivityAt !== null &&
    session.lastActivityAt.getTime() > session.returnTime.getTime();
  const candidateMs =
    hasValidActivity && session.lastActivityAt
      ? session.lastActivityAt.getTime()
      : expectedFinishMs;

  return new Date(Math.max(candidateMs, safeFloorMs));
}

export class WorkSessionService {
  constructor(
    private readonly sessionRepository: IWorkSessionRepository,
    private readonly scheduleRepository: IWorkScheduleRepository,
    private readonly auditLogRepository: IAuditLogRepository = new AuditLogRepository(),
    private readonly transactionManager: ITransactionManager = new PrismaTransactionManager(),
  ) {}

  async getByDate(userId: string, rawDate: string): Promise<WorkSessionDto> {
    const workDate = parseWorkDate(rawDate);
    const session = await this.sessionRepository.findByUserAndDate(userId, workDate);
    if (!session) {
      return emptyWorkSessionDto(formatWorkDate(workDate));
    }

    return toWorkSessionDto(session);
  }

  async getMonthlyBalance(userId: string, rawMonth: string): Promise<WorkBalanceDto> {
    const { month, startDate, endDate } = parseMonthRange(rawMonth);
    const [schedule, completedSessions] = await Promise.all([
      this.scheduleRepository.findByUserId(userId),
      this.sessionRepository.findCompletedInRange(userId, startDate, endDate),
    ]);

    const expectedDailyMinutes =
      schedule?.expectedDailyMinutes ?? DEFAULT_EXPECTED_DAILY_MINUTES;
    const workingDays = schedule?.workingDays ?? DEFAULT_WORKING_DAYS;
    const minOvertimeMinutes = schedule?.minOvertimeMinutes ?? DEFAULT_TOLERANCE_MINUTES;
    const minOwedMinutes = schedule?.minOwedMinutes ?? DEFAULT_TOLERANCE_MINUTES;

    let totalWorkedMinutes = 0;
    let totalExpectedMinutes = 0;
    let netMinutes = 0;

    for (const session of completedSessions) {
      if (!session.startTime || !session.endTime) continue;

      const grossMs = Math.max(0, session.endTime.getTime() - session.startTime.getTime());
      const lunchMs =
        session.lunchTime && session.returnTime
          ? Math.max(0, session.returnTime.getTime() - session.lunchTime.getTime())
          : 0;

      let timeOffMs = 0;

      for (const entry of session.timeOffs)
        timeOffMs += Math.max(0, entry.endTime.getTime() - entry.startTime.getTime());

      const workedMinutes = Math.max(0, Math.round((grossMs - lunchMs - timeOffMs) / 60_000));
      const isoWeekday = getIsoWeekday(session.workDate);
      const expectedForDay = workingDays.includes(isoWeekday) ? expectedDailyMinutes : 0;

      totalWorkedMinutes += workedMinutes;
      totalExpectedMinutes += expectedForDay;
      netMinutes += calculateDayAdjustedBalanceMinutes(
        workedMinutes,
        expectedForDay,
        minOvertimeMinutes,
        minOwedMinutes,
      );
    }

    return {
      month,
      completedDays: completedSessions.length,
      totalWorkedMinutes,
      totalExpectedMinutes,
      netMinutes,
      extraMinutes: netMinutes > 0 ? netMinutes : 0,
      owedMinutes: netMinutes < 0 ? Math.abs(netMinutes) : 0,
    };
  }

  async upsertByDate(
    userId: string,
    rawDate: string,
    payload: UpsertWorkSessionRequest,
  ): Promise<WorkSessionDto> {
    const workDate = parseWorkDate(rawDate);
    const schedule = await this.scheduleRepository.findByUserId(userId);
    const minLunchMinutes = schedule?.minLunchMinutes ?? DEFAULT_MIN_LUNCH_MINUTES;

    return this.transactionManager.run(async tx => {
      const existing = tx
        ? await this.sessionRepository.findByUserAndDate(userId, workDate, tx)
        : await this.sessionRepository.findByUserAndDate(userId, workDate);

      const mergedEvents: ChronologicalEvents = {
        startTime:
          payload.startTime !== undefined
            ? parseOptionalTimestamp(payload.startTime, 'Start time', workDate)
            : existing?.startTime ?? null,
        lunchTime:
          payload.lunchTime !== undefined
            ? parseOptionalTimestamp(payload.lunchTime, 'Lunch time', workDate)
            : existing?.lunchTime ?? null,
        returnTime:
          payload.returnTime !== undefined
            ? parseOptionalTimestamp(payload.returnTime, 'Return time', workDate)
            : existing?.returnTime ?? null,
        endTime:
          payload.endTime !== undefined
            ? parseOptionalTimestamp(payload.endTime, 'End time', workDate)
            : existing?.endTime ?? null,
      };

      validateChronologicalEvents(mergedEvents, minLunchMinutes);

      if (existing && existing.timeOffs.length > 0) {
        for (const timeOff of existing.timeOffs) {
          validateTimeOffBounds(
            { id: timeOff.id, startTime: timeOff.startTime, endTime: timeOff.endTime },
            mergedEvents,
            existing.timeOffs,
          );
        }
      }

      if (existing?.snackBreaks && existing.snackBreaks.length > 0) {
        for (const snack of existing.snackBreaks) {
          validateSnackBreakBounds(
            { period: snack.period, startTime: snack.startTime, endTime: snack.endTime },
            mergedEvents,
          );
        }
      }

      let notes: string | null = existing?.notes ?? null;

      if (payload.notes !== undefined) {
        if (payload.notes === null) {
          notes = null;
        } else if (typeof payload.notes !== 'string') {
          throw new ValidationError('Notes must be a string.', 'VALIDATION_ERROR');
        } else {
          const trimmedNotes = payload.notes.trim();

          if (trimmedNotes.length > SESSION_NOTES_MAX_LENGTH)
            throw new ValidationError(
              `Notes must be at most ${SESSION_NOTES_MAX_LENGTH} characters.`,
              'VALIDATION_ERROR',
            );

          notes = trimmedNotes || null;
        }
      }

      const saveData: SaveWorkSessionData = {
        ...mergedEvents,
        notes,
      };

      if (payload.endTime !== undefined) {
        saveData.autoEnded = false;
        saveData.autoEndConfirmedAt =
          mergedEvents.endTime !== null
            ? existing?.autoEnded
              ? new Date()
              : existing?.autoEndConfirmedAt ?? null
            : null;
      }

      const saved = tx
        ? await this.sessionRepository.upsertSession(userId, workDate, saveData, tx)
        : await this.sessionRepository.upsertSession(userId, workDate, saveData);

      return toWorkSessionDto(saved);
    });
  }

  async clearEventCascade(
    userId: string,
    rawDate: string,
    rawEventKey: string,
  ): Promise<WorkSessionDto> {
    if (!isValidEventKey(rawEventKey))
      throw new ValidationError(
        'Event key must be start, lunch, return, or end.',
        'SESSION_INVALID_EVENT_KEY',
      );

    const workDate = parseWorkDate(rawDate);

    return this.transactionManager.run(async tx => {
      const existing = tx
        ? await this.sessionRepository.findByUserAndDate(userId, workDate, tx)
        : await this.sessionRepository.findByUserAndDate(userId, workDate);

      if (!existing)
        throw new NotFoundError('Work session not found.', 'SESSION_NOT_FOUND');

      const clearedEvents: ChronologicalEvents = {
        startTime: existing.startTime,
        lunchTime: existing.lunchTime,
        returnTime: existing.returnTime,
        endTime: existing.endTime,
      };

      const startIndex = WORK_EVENT_ORDER.indexOf(rawEventKey);
      const fieldMap: Record<WorkEventKey, keyof ChronologicalEvents> = {
        start: 'startTime',
        lunch: 'lunchTime',
        return: 'returnTime',
        end: 'endTime',
      };

      for (const key of WORK_EVENT_ORDER.slice(startIndex)) {
        clearedEvents[fieldMap[key]] = null;
      }

      const clearAll = rawEventKey === 'start';
      const clearAfternoonSnack = rawEventKey === 'lunch' || rawEventKey === 'return';

      const removedSnacks = (existing.snackBreaks ?? []).filter(
        snack => clearAll || (clearAfternoonSnack && snack.period === SnackPeriod.AFTERNOON),
      );
      const removedSnackIds = new Set(removedSnacks.map(snack => snack.id));
      const removedLinkedTimeOffs = existing.timeOffs.filter(
        entry =>
          entry.snackBreakEntryId !== null &&
          (clearAll || removedSnackIds.has(entry.snackBreakEntryId)),
      );

      const updated = tx
        ? await this.sessionRepository.clearEvents(
            existing.id,
            userId,
            clearedEvents,
            clearAll,
            clearAfternoonSnack,
            tx,
          )
        : await this.sessionRepository.clearEvents(
            existing.id,
            userId,
            clearedEvents,
            clearAll,
            clearAfternoonSnack,
          );

      for (const snack of removedSnacks) {
        const linkedDelay =
          removedLinkedTimeOffs.find(entry => entry.snackBreakEntryId === snack.id) ?? null;
        const auditData = {
          userId,
          entityType: 'SNACK_BREAK',
          entityId: snack.id,
          action: 'DELETE',
          beforeData: {
            ...toSnackBreakEntryDto(snack),
            generatedTimeOff: linkedDelay ? toTimeOffEntryDto(linkedDelay) : null,
          },
          afterData: null,
        };

        if (tx) await this.auditLogRepository.create(auditData, tx);
        else await this.auditLogRepository.create(auditData);
      }

      for (const entry of removedLinkedTimeOffs) {
        const auditData = {
          userId,
          entityType: 'TIME_OFF',
          entityId: entry.id,
          action: 'DELETE',
          beforeData: { ...toTimeOffEntryDto(entry) },
          afterData: null,
        };

        if (tx) await this.auditLogRepository.create(auditData, tx);
        else await this.auditLogRepository.create(auditData);
      }

      return toWorkSessionDto(updated);
    });
  }

  async recordActivity(userId: string, rawDate: string): Promise<void> {
    const workDate = parseWorkDate(rawDate);
    await this.sessionRepository.recordLastActivity(userId, workDate, new Date());
  }

  async reconcileAutoEnd(userId: string): Promise<AutoEndReconcileResponse> {
    const schedule = await this.scheduleRepository.findByUserId(userId);
    const timeZone = schedule?.timezone ?? DEFAULT_TIMEZONE;
    const todayYmd = formatYmdInTimezone(new Date(), timeZone);
    const todayWorkDate = parseWorkDate(todayYmd);
    const incomplete = await this.sessionRepository.findIncompleteBeforeDate(userId, todayWorkDate);

    const expectedDailyMinutes =
      schedule?.expectedDailyMinutes ?? DEFAULT_EXPECTED_DAILY_MINUTES;
    const minLunchMinutes = schedule?.minLunchMinutes ?? DEFAULT_MIN_LUNCH_MINUTES;

    for (const session of incomplete) {
      const resolvedEndTime = computeAutoEndTime(session, expectedDailyMinutes, minLunchMinutes);

      if (!resolvedEndTime) continue;

      await this.sessionRepository.markAutoEnded(session.id, userId, resolvedEndTime);
    }

    const pending = await this.sessionRepository.findPendingAutoEndConfirmations(userId);

    return {
      pendingConfirmations: pending.map(toWorkSessionDto),
    };
  }

  async confirmAutoEnd(userId: string, rawDate: string): Promise<WorkSessionDto> {
    const workDate = parseWorkDate(rawDate);
    const existing = await this.sessionRepository.findByUserAndDate(userId, workDate);

    if (!existing)
      throw new NotFoundError('Work session not found.', 'SESSION_NOT_FOUND');

    if (!existing.autoEnded || !existing.endTime)
      throw new ValidationError(
        'Work session does not have an automatic end time awaiting confirmation.',
        'SESSION_AUTO_END_NOT_PENDING',
      );

    const updated = await this.sessionRepository.confirmAutoEnd(userId, workDate, new Date());

    if (!updated)
      throw new NotFoundError('Work session not found.', 'SESSION_NOT_FOUND');

    return toWorkSessionDto(updated);
  }
}
