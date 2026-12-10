import { ScheduleType } from '@prisma/client';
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
): number {
  const resolved = raw === undefined ? fallback : Number(raw);

  if (!Number.isInteger(resolved) || resolved < 0 || resolved > max)
    throw new ValidationError(`${fieldLabel} must be between 0 and ${max} minutes.`);

  return resolved;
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
      throw new ValidationError('Timezone must be a valid IANA timezone (e.g., America/Sao_Paulo).');

    const scheduleType = payload.scheduleType ?? ScheduleType.SPLIT;

    if (scheduleType !== ScheduleType.CONTINUOUS && scheduleType !== ScheduleType.SPLIT)
      throw new ValidationError('Schedule type must be CONTINUOUS or SPLIT.');

    if (!Array.isArray(payload.workingDays) || payload.workingDays.length === 0)
      throw new ValidationError('Select at least one working day.');

    const uniqueDays = Array.from(new Set(payload.workingDays)).sort((a, b) => a - b);
    const invalidDay = uniqueDays.some(day => !Number.isInteger(day) || day < 1 || day > 7);

    if (invalidDay)
      throw new ValidationError('Working days must be integers between 1 (Monday) and 7 (Sunday).');

    const expectedStartTime = payload.expectedStartTime ?? '';
    const expectedEndTime = payload.expectedEndTime ?? '';

    if (!isValidHHMM(expectedStartTime))
      throw new ValidationError('Expected start time must be formatted as HH:MM.');

    if (!isValidHHMM(expectedEndTime))
      throw new ValidationError('Expected end time must be formatted as HH:MM.');

    if (toMinutes(expectedStartTime) >= toMinutes(expectedEndTime))
      throw new ValidationError('Expected start time must be earlier than expected end time.');

    const expectedDailyMinutes = Number(payload.expectedDailyMinutes);

    if (
      !Number.isInteger(expectedDailyMinutes) ||
      expectedDailyMinutes < MIN_DAILY_MINUTES ||
      expectedDailyMinutes > MAX_DAILY_MINUTES
    )
      throw new ValidationError(
        `Expected daily working minutes must be between ${MIN_DAILY_MINUTES} and ${MAX_DAILY_MINUTES}.`,
      );

    const minLunchMinutes = parseNonNegativeMinutes(
      payload.minLunchMinutes,
      0,
      MAX_MIN_LUNCH_MINUTES,
      'Minimum lunch duration',
    );
    const minOvertimeMinutes = parseNonNegativeMinutes(
      payload.minOvertimeMinutes,
      DEFAULT_TOLERANCE_MINUTES,
      MAX_TOLERANCE_MINUTES,
      'Minimum overtime duration',
    );
    const minOwedMinutes = parseNonNegativeMinutes(
      payload.minOwedMinutes,
      DEFAULT_TOLERANCE_MINUTES,
      MAX_TOLERANCE_MINUTES,
      'Minimum owed duration',
    );

    let expectedLunchStart: string | null = payload.expectedLunchStart ?? null;
    let expectedLunchEnd: string | null = payload.expectedLunchEnd ?? null;

    if (scheduleType === ScheduleType.SPLIT) {
      if (!expectedLunchStart || !isValidHHMM(expectedLunchStart))
        throw new ValidationError('Expected lunch start time is required for split schedules.');

      if (!expectedLunchEnd || !isValidHHMM(expectedLunchEnd))
        throw new ValidationError('Expected lunch end time is required for split schedules.');

      if (toMinutes(expectedLunchStart) <= toMinutes(expectedStartTime))
        throw new ValidationError('Expected lunch start must be later than expected start time.');

      if (toMinutes(expectedLunchEnd) <= toMinutes(expectedLunchStart))
        throw new ValidationError('Expected lunch end must be later than expected lunch start.');

      if (toMinutes(expectedLunchEnd) - toMinutes(expectedLunchStart) < minLunchMinutes)
        throw new ValidationError(
          `Expected lunch break cannot be shorter than the minimum ${minLunchMinutes} minutes.`,
        );

      if (toMinutes(expectedLunchEnd) >= toMinutes(expectedEndTime))
        throw new ValidationError('Expected lunch end must be earlier than expected end time.');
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
      minOvertimeMinutes,
      minOwedMinutes,
    };
  }
}
