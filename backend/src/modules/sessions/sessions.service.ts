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
  validateTimeOffBounds,
  type ChronologicalEvents,
  type WorkEventKey,
} from '../../shared/utils/workTimeRules';
import type { IWorkScheduleRepository } from '../schedules/schedules.repository';
import type { IWorkSessionRepository } from './sessions.repository';
import {
  emptyWorkSessionDto,
  toWorkSessionDto,
  type UpsertWorkSessionRequest,
  type WorkBalanceDto,
  type WorkSessionDto,
} from './sessions.types';

const DEFAULT_WORKING_DAYS = [1, 2, 3, 4, 5];

function isValidEventKey(raw: string): raw is WorkEventKey {
  return WORK_EVENT_ORDER.includes(raw as WorkEventKey);
}

function getIsoWeekday(utcDate: Date): number {
  const day = utcDate.getUTCDay();
  return day === 0 ? 7 : day;
}

export class WorkSessionService {
  constructor(
    private readonly sessionRepository: IWorkSessionRepository,
    private readonly scheduleRepository: IWorkScheduleRepository,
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
    const existing = await this.sessionRepository.findByUserAndDate(userId, workDate);
    const schedule = await this.scheduleRepository.findByUserId(userId);
    const minLunchMinutes = schedule?.minLunchMinutes ?? DEFAULT_MIN_LUNCH_MINUTES;

    const mergedEvents: ChronologicalEvents = {
      startTime:
        payload.startTime !== undefined
          ? parseOptionalTimestamp(payload.startTime, 'Start time')
          : existing?.startTime ?? null,
      lunchTime:
        payload.lunchTime !== undefined
          ? parseOptionalTimestamp(payload.lunchTime, 'Lunch time')
          : existing?.lunchTime ?? null,
      returnTime:
        payload.returnTime !== undefined
          ? parseOptionalTimestamp(payload.returnTime, 'Return time')
          : existing?.returnTime ?? null,
      endTime:
        payload.endTime !== undefined
          ? parseOptionalTimestamp(payload.endTime, 'End time')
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

    const saved = await this.sessionRepository.upsertSession(userId, workDate, {
      ...mergedEvents,
      notes,
    });

    return toWorkSessionDto(saved);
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
    const existing = await this.sessionRepository.findByUserAndDate(userId, workDate);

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

    const updated = await this.sessionRepository.clearEvents(
      existing.id,
      userId,
      clearedEvents,
      rawEventKey === 'start',
      rawEventKey === 'lunch' || rawEventKey === 'return',
    );

    return toWorkSessionDto(updated);
  }
}
