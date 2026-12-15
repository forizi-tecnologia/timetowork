import { ValidationError } from '../errors/AppError';

export type WorkEventKey = 'start' | 'lunch' | 'return' | 'end';

export const WORK_EVENT_ORDER: WorkEventKey[] = ['start', 'lunch', 'return', 'end'];
export const MS_PER_MINUTE = 60_000;
export const DEFAULT_MIN_LUNCH_MINUTES = 60;
export const DEFAULT_EXPECTED_DAILY_MINUTES = 480;
export const DEFAULT_TOLERANCE_MINUTES = 12;
export const TIME_OFF_REASON_MAX_LENGTH = 100;
export const SESSION_NOTES_MAX_LENGTH = 1000;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_PATTERN = /^\d{4}-\d{2}$/;
const HHMM_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const ISO_TIMESTAMP_PATTERN =
  /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,6})?)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/;
const MS_PER_DAY = 86_400_000;

export function parseMonthRange(rawMonth: string): { month: string; startDate: Date; endDate: Date } {
  if (!MONTH_PATTERN.test(rawMonth))
    throw new ValidationError('Month must be formatted as YYYY-MM.', 'SESSION_INVALID_MONTH_FORMAT');

  const [year, monthNumber] = rawMonth.split('-').map(Number);

  if (monthNumber < 1 || monthNumber > 12)
    throw new ValidationError('Month must be between 01 and 12.', 'SESSION_INVALID_MONTH');

  const startDate = new Date(Date.UTC(year, monthNumber - 1, 1));
  const endDate = new Date(Date.UTC(year, monthNumber, 0));

  return {
    month: rawMonth,
    startDate,
    endDate,
  };
}

export function parseWorkDate(rawDate: string): Date {
  if (!DATE_PATTERN.test(rawDate))
    throw new ValidationError(
      'Work date must be formatted as YYYY-MM-DD.',
      'SESSION_INVALID_DATE_FORMAT',
    );

  const parsed = new Date(`${rawDate}T00:00:00.000Z`);

  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== rawDate)
    throw new ValidationError('Work date is not a valid calendar date.', 'SESSION_INVALID_DATE');

  return parsed;
}

export function formatWorkDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function getIsoWeekday(utcDate: Date): number {
  const day = utcDate.getUTCDay();
  return day === 0 ? 7 : day;
}

function parseIsoTimestampString(raw: string, fieldLabel: string, workDate?: Date): Date {
  if (!ISO_TIMESTAMP_PATTERN.test(raw))
    throw new ValidationError(
      `${fieldLabel} must be a valid ISO timestamp.`,
      'SESSION_INVALID_TIMESTAMP',
    );

  const datePart = raw.slice(0, 10);
  const calendarDate = new Date(`${datePart}T00:00:00.000Z`);

  if (Number.isNaN(calendarDate.getTime()) || calendarDate.toISOString().slice(0, 10) !== datePart)
    throw new ValidationError(
      `${fieldLabel} must be a valid ISO timestamp.`,
      'SESSION_INVALID_TIMESTAMP',
    );

  const parsed = new Date(raw);

  if (Number.isNaN(parsed.getTime()))
    throw new ValidationError(
      `${fieldLabel} must be a valid ISO timestamp.`,
      'SESSION_INVALID_TIMESTAMP',
    );

  if (workDate) {
    const minMs = workDate.getTime() - 2 * MS_PER_DAY;
    const maxMs = workDate.getTime() + 3 * MS_PER_DAY;

    if (parsed.getTime() < minMs || parsed.getTime() >= maxMs)
      throw new ValidationError(
        `${fieldLabel} must be within 2 days of the work date.`,
        'SESSION_INVALID_TIMESTAMP',
      );
  }

  return parsed;
}

export function parseOptionalTimestamp(
  raw: unknown,
  fieldLabel: string,
  workDate?: Date,
): Date | null {
  if (raw === null || raw === undefined) return null;

  if (typeof raw !== 'string')
    throw new ValidationError(
      `${fieldLabel} must be a valid ISO timestamp.`,
      'SESSION_INVALID_TIMESTAMP',
    );

  return parseIsoTimestampString(raw, fieldLabel, workDate);
}

export function parseRequiredTimestamp(
  raw: unknown,
  fieldLabel: string,
  workDate?: Date,
): Date {
  if (typeof raw !== 'string' || raw.trim().length === 0)
    throw new ValidationError(`${fieldLabel} is required.`, 'SESSION_REQUIRED_TIMESTAMP');

  return parseIsoTimestampString(raw, fieldLabel, workDate);
}

export function isValidHHMM(value: unknown): value is string {
  return typeof value === 'string' && HHMM_PATTERN.test(value);
}

export function formatMinutesLabel(minutes: number): string {
  if (minutes % 60 === 0) {
    const hours = minutes / 60;
    return hours === 1 ? '1 hour' : `${hours} hours`;
  }
  return `${minutes} minutes`;
}

export interface ChronologicalEvents {
  startTime: Date | null;
  lunchTime: Date | null;
  returnTime: Date | null;
  endTime: Date | null;
}

export function validateChronologicalEvents(
  events: ChronologicalEvents,
  minLunchMinutes: number = DEFAULT_MIN_LUNCH_MINUTES,
): void {
  const { startTime, lunchTime, returnTime, endTime } = events;

  if (startTime && lunchTime && startTime.getTime() >= lunchTime.getTime())
    throw new ValidationError(
      'Start time must be earlier than lunch time.',
      'SESSION_START_BEFORE_LUNCH',
    );

  if (startTime && returnTime && startTime.getTime() >= returnTime.getTime())
    throw new ValidationError(
      'Start time must be earlier than return time.',
      'SESSION_START_BEFORE_RETURN',
    );

  if (startTime && endTime && startTime.getTime() >= endTime.getTime())
    throw new ValidationError(
      'Start time must be earlier than end time.',
      'SESSION_START_BEFORE_END',
    );

  if (lunchTime && returnTime) {
    if (lunchTime.getTime() >= returnTime.getTime())
      throw new ValidationError(
        'Lunch time must be earlier than return time.',
        'SESSION_LUNCH_BEFORE_RETURN',
      );

    const lunchMinutes = (returnTime.getTime() - lunchTime.getTime()) / 60_000;

    if (lunchMinutes < minLunchMinutes)
      throw new ValidationError(
        `Lunch duration must be at least ${formatMinutesLabel(minLunchMinutes)}.`,
        'SESSION_LUNCH_MIN_DURATION',
        { minLunchMinutes },
      );
  }

  if (lunchTime && endTime && lunchTime.getTime() >= endTime.getTime())
    throw new ValidationError(
      'Lunch time must be earlier than end time.',
      'SESSION_LUNCH_BEFORE_END',
    );

  if (returnTime && endTime && returnTime.getTime() >= endTime.getTime())
    throw new ValidationError(
      'Return time must be earlier than end time.',
      'SESSION_RETURN_BEFORE_END',
    );
}

export interface TimeInterval {
  id?: string;
  startTime: Date;
  endTime: Date;
}

export function validateTimeOffBounds(
  candidate: TimeInterval,
  sessionEvents: ChronologicalEvents,
  existingEntries: TimeInterval[],
): void {
  if (candidate.startTime.getTime() >= candidate.endTime.getTime())
    throw new ValidationError(
      'Time off start time must be earlier than end time.',
      'TIME_OFF_START_BEFORE_END',
    );

  if (!sessionEvents.startTime)
    throw new ValidationError(
      'Register your workday start time before adding time off.',
      'TIME_OFF_WORK_START_REQUIRED',
    );

  if (candidate.startTime.getTime() < sessionEvents.startTime.getTime())
    throw new ValidationError(
      'Time off must occur after workday start time.',
      'TIME_OFF_AFTER_WORK_START',
    );

  if (sessionEvents.endTime && candidate.endTime.getTime() > sessionEvents.endTime.getTime())
    throw new ValidationError(
      'Time off must finish before workday end time.',
      'TIME_OFF_BEFORE_WORK_END',
    );

  const lunchMs = sessionEvents.lunchTime?.getTime() ?? null;
  const returnMs = sessionEvents.returnTime?.getTime() ?? null;
  const candStart = candidate.startTime.getTime();
  const candEnd = candidate.endTime.getTime();

  if (lunchMs !== null && returnMs !== null) {
    if (candStart < returnMs && candEnd > lunchMs)
      throw new ValidationError(
        'Time off cannot overlap with lunch break.',
        'TIME_OFF_OVERLAPS_LUNCH',
      );
  } else if (lunchMs !== null && candEnd > lunchMs) {
    throw new ValidationError(
      'Morning time off must end before lunch time.',
      'TIME_OFF_MORNING_BEFORE_LUNCH',
    );
  }

  for (const existing of existingEntries) {
    if (candidate.id && existing.id === candidate.id) continue;

    const existStart = existing.startTime.getTime();
    const existEnd = existing.endTime.getTime();

    if (candStart < existEnd && candEnd > existStart)
      throw new ValidationError(
        'Time off overlaps with an existing time off entry.',
        'TIME_OFF_OVERLAPS_EXISTING',
      );
  }
}

export interface SnackBreakBoundCandidate {
  period: 'MORNING' | 'AFTERNOON';
  startTime: Date;
  endTime: Date | null;
}

export function validateSnackBreakBounds(
  candidate: SnackBreakBoundCandidate,
  sessionEvents: ChronologicalEvents,
): void {
  if (sessionEvents.endTime && candidate.endTime === null)
    throw new ValidationError(
      'Stop active snack break before registering workday end time.',
      'SNACK_ACTIVE_BEFORE_WORK_END',
    );

  const checkEnd = candidate.endTime ?? candidate.startTime;

  if (candidate.period === 'MORNING') {
    if (!sessionEvents.startTime || candidate.startTime.getTime() < sessionEvents.startTime.getTime())
      throw new ValidationError(
        'Snack break must start after workday start time.',
        'SNACK_AFTER_WORK_START',
      );

    if (sessionEvents.lunchTime && checkEnd.getTime() > sessionEvents.lunchTime.getTime())
      throw new ValidationError(
        'Morning snack break must finish before lunch time.',
        'SNACK_MORNING_BEFORE_LUNCH',
      );
  } else {
    if (!sessionEvents.returnTime || candidate.startTime.getTime() < sessionEvents.returnTime.getTime())
      throw new ValidationError(
        'Afternoon snack break must start after lunch return.',
        'SNACK_AFTERNOON_AFTER_RETURN',
      );
  }

  if (sessionEvents.endTime && checkEnd.getTime() > sessionEvents.endTime.getTime())
    throw new ValidationError(
      'Snack break must finish before workday end time.',
      'SNACK_BEFORE_WORK_END',
    );
}

export function toEpochMinutes(date: Date): number {
  return Math.floor(date.getTime() / MS_PER_MINUTE);
}

export function diffEpochMinutes(start: Date, end: Date): number {
  return Math.max(0, toEpochMinutes(end) - toEpochMinutes(start));
}

export function calculateWorkedMinutes(
  session: ChronologicalEvents,
  timeOffs: readonly TimeInterval[],
): number | null {
  if (!session.startTime || !session.endTime) return null;

  const grossMinutes = diffEpochMinutes(session.startTime, session.endTime);
  const lunchMinutes =
    session.lunchTime && session.returnTime
      ? diffEpochMinutes(session.lunchTime, session.returnTime)
      : 0;

  let timeOffMinutes = 0;

  for (const entry of timeOffs)
    timeOffMinutes += diffEpochMinutes(entry.startTime, entry.endTime);

  return Math.max(0, grossMinutes - lunchMinutes - timeOffMinutes);
}

export function calculateDayAdjustedBalanceMinutes(
  workedMinutes: number,
  expectedForDay: number,
  minOvertimeMinutes: number,
  minOwedMinutes: number,
): number {
  const rawDiff = workedMinutes - expectedForDay;

  if (rawDiff > 0)
    return rawDiff > minOvertimeMinutes ? rawDiff : 0;

  if (rawDiff < 0)
    return Math.abs(rawDiff) > minOwedMinutes ? rawDiff : 0;

  return 0;
}
