import { ScheduleType, SnackBreakMode } from '@prisma/client';
import { ValidationError } from '../../shared/errors/AppError';
import { isValidHHMM } from '../../shared/utils/workTimeRules';
import type { IWorkScheduleRepository } from './schedules.repository';
import {
  toWorkScheduleDto,
  type UpdateWorkScheduleRequest,
  type WorkScheduleDto,
} from './schedules.types';

const MIN_DAILY_MINUTES = 60;
const MAX_DAILY_MINUTES = 999;
const MAX_MIN_LUNCH_MINUTES = 999;
const MAX_TOLERANCE_MINUTES = 100;
const DEFAULT_TOLERANCE_MINUTES = 12;
const DEFAULT_SNACK_BREAK_MINUTES = 15;
const MAX_SNACK_BREAK_MINUTES = 120;

function isValidIanaTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function parseNonNegativeMinutes(
  raw: unknown,
  fallback: number,
  max: number,
  fieldLabel: string,
  errorCode: string,
): number {
  if (raw === undefined) return fallback;

  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0 || raw > max)
    throw new ValidationError(`${fieldLabel} must be between 0 and ${max} minutes.`, errorCode);

  return raw;
}

export class WorkScheduleService {
  constructor(private readonly scheduleRepository: IWorkScheduleRepository) {}

  async getForUser(userId: string): Promise<WorkScheduleDto> {
    const existing = await this.scheduleRepository.findByUserId(userId);

    if (existing) return toWorkScheduleDto(existing);

    const created = await this.scheduleRepository.createDefault(userId);
    return toWorkScheduleDto(created);
  }

  async updateForUser(
    userId: string,
    payload: Partial<UpdateWorkScheduleRequest>,
  ): Promise<WorkScheduleDto> {
    const validated = this.validateInput(payload);
    const updated = await this.scheduleRepository.upsert(userId, validated);
    return toWorkScheduleDto(updated);
  }

  private validateInput(payload: Partial<UpdateWorkScheduleRequest>): UpdateWorkScheduleRequest {
    const timezone = typeof payload.timezone === 'string' ? payload.timezone.trim() : '';

    if (!timezone || !isValidIanaTimezone(timezone))
      throw new ValidationError(
        'Timezone must be a valid IANA timezone (e.g., America/Sao_Paulo).',
        'SCHEDULE_INVALID_TIMEZONE',
      );

    const scheduleType = payload.scheduleType ?? ScheduleType.SPLIT;

    if (scheduleType !== ScheduleType.CONTINUOUS && scheduleType !== ScheduleType.SPLIT)
      throw new ValidationError('Schedule type must be CONTINUOUS or SPLIT.', 'SCHEDULE_INVALID_TYPE');

    if (!Array.isArray(payload.workingDays) || payload.workingDays.length === 0)
      throw new ValidationError('Select at least one working day.', 'SCHEDULE_WORKING_DAYS_REQUIRED');

    const uniqueDays = Array.from(new Set(payload.workingDays)).sort((a, b) => a - b);
    const invalidDay = uniqueDays.some(day => !Number.isInteger(day) || day < 1 || day > 7);

    if (invalidDay)
      throw new ValidationError(
        'Working days must be integers between 1 (Monday) and 7 (Sunday).',
        'SCHEDULE_WORKING_DAYS_INVALID',
      );

    const rawStartTime: unknown = payload.expectedStartTime;
    const rawEndTime: unknown = payload.expectedEndTime;

    if (!isValidHHMM(rawStartTime))
      throw new ValidationError(
        'Expected start time must be formatted as HH:MM.',
        'SCHEDULE_INVALID_START_TIME',
      );

    if (!isValidHHMM(rawEndTime))
      throw new ValidationError(
        'Expected end time must be formatted as HH:MM.',
        'SCHEDULE_INVALID_END_TIME',
      );

    const expectedStartTime = rawStartTime;
    const expectedEndTime = rawEndTime;

    if (toMinutes(expectedStartTime) >= toMinutes(expectedEndTime))
      throw new ValidationError(
        'Expected start time must be earlier than expected end time.',
        'SCHEDULE_START_BEFORE_END',
      );

    const rawDailyMinutes: unknown = payload.expectedDailyMinutes;

    if (
      typeof rawDailyMinutes !== 'number' ||
      !Number.isInteger(rawDailyMinutes) ||
      rawDailyMinutes < MIN_DAILY_MINUTES ||
      rawDailyMinutes > MAX_DAILY_MINUTES
    )
      throw new ValidationError(
        `Expected daily working minutes must be between ${MIN_DAILY_MINUTES} and ${MAX_DAILY_MINUTES}.`,
        'SCHEDULE_INVALID_DAILY_MINUTES',
      );

    const expectedDailyMinutes = rawDailyMinutes;

    const minLunchMinutes = parseNonNegativeMinutes(
      payload.minLunchMinutes,
      0,
      MAX_MIN_LUNCH_MINUTES,
      'Minimum lunch duration',
      'SCHEDULE_INVALID_MIN_LUNCH',
    );
    const snackBreakMode =
      payload.snackBreakMode === undefined ? SnackBreakMode.TWO_PERIODS : payload.snackBreakMode;

    if (
      snackBreakMode !== SnackBreakMode.TWO_PERIODS &&
      snackBreakMode !== SnackBreakMode.SINGLE_PERIOD
    )
      throw new ValidationError(
        'Snack break mode must be TWO_PERIODS or SINGLE_PERIOD.',
        'SCHEDULE_INVALID_SNACK_MODE',
      );

    const snackBreakMinutes = parseNonNegativeMinutes(
      payload.snackBreakMinutes,
      DEFAULT_SNACK_BREAK_MINUTES,
      MAX_SNACK_BREAK_MINUTES,
      'Snack break duration',
      'SCHEDULE_INVALID_SNACK_MINUTES',
    );
    const minOvertimeMinutes = parseNonNegativeMinutes(
      payload.minOvertimeMinutes,
      DEFAULT_TOLERANCE_MINUTES,
      MAX_TOLERANCE_MINUTES,
      'Minimum overtime duration',
      'SCHEDULE_INVALID_MIN_OVERTIME',
    );
    const minOwedMinutes = parseNonNegativeMinutes(
      payload.minOwedMinutes,
      DEFAULT_TOLERANCE_MINUTES,
      MAX_TOLERANCE_MINUTES,
      'Minimum owed duration',
      'SCHEDULE_INVALID_MIN_OWED',
    );

    const rawLunchStart: unknown = payload.expectedLunchStart;
    const rawLunchEnd: unknown = payload.expectedLunchEnd;
    let expectedLunchStart: string | null = null;
    let expectedLunchEnd: string | null = null;

    if (scheduleType === ScheduleType.SPLIT) {
      if (!isValidHHMM(rawLunchStart))
        throw new ValidationError(
          'Expected lunch start time is required for split schedules.',
          'SCHEDULE_LUNCH_START_REQUIRED',
        );

      if (!isValidHHMM(rawLunchEnd))
        throw new ValidationError(
          'Expected lunch end time is required for split schedules.',
          'SCHEDULE_LUNCH_END_REQUIRED',
        );

      expectedLunchStart = rawLunchStart;
      expectedLunchEnd = rawLunchEnd;

      if (toMinutes(expectedLunchStart) <= toMinutes(expectedStartTime))
        throw new ValidationError(
          'Expected lunch start must be later than expected start time.',
          'SCHEDULE_LUNCH_AFTER_START',
        );

      if (toMinutes(expectedLunchEnd) <= toMinutes(expectedLunchStart))
        throw new ValidationError(
          'Expected lunch end must be later than expected lunch start.',
          'SCHEDULE_LUNCH_START_BEFORE_END',
        );

      if (toMinutes(expectedLunchEnd) - toMinutes(expectedLunchStart) < minLunchMinutes)
        throw new ValidationError(
          `Expected lunch break cannot be shorter than the minimum ${minLunchMinutes} minutes.`,
          'SCHEDULE_LUNCH_MIN_DURATION',
          { minLunchMinutes },
        );

      if (toMinutes(expectedLunchEnd) >= toMinutes(expectedEndTime))
        throw new ValidationError(
          'Expected lunch end must be earlier than expected end time.',
          'SCHEDULE_LUNCH_BEFORE_WORK_END',
        );
    } else {
      expectedLunchStart = null;
      expectedLunchEnd = null;
    }

    return {
      timezone,
      scheduleType,
      workingDays: uniqueDays,
      expectedStartTime,
      expectedLunchStart,
      expectedLunchEnd,
      expectedEndTime,
      expectedDailyMinutes,
      minLunchMinutes,
      snackBreakMode,
      snackBreakMinutes,
      minOvertimeMinutes,
      minOwedMinutes,
    };
  }
}
