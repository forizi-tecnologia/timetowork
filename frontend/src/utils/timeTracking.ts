import type { TimeFormat } from '@/hooks/usePreferences';
import { interpolate, type TranslationSchema } from '@/locales';
import { enUS } from '@/locales/en-US';
import type { SupportedLocale } from '@/types/auth';
import type { SnackBreakMode, SnackPeriod, WorkScheduleDto } from '@/types/work';

export type WorkEventKey = 'start' | 'lunch' | 'return' | 'end';
export type WorkdayPhase =
  | 'not_started'
  | 'working_morning'
  | 'on_lunch'
  | 'working_afternoon'
  | 'on_time_off'
  | 'completed';
export type TimeTrackingValidationMessages = TranslationSchema['dashboard']['validation'];
export type WorkStepLabels = TranslationSchema['dashboard']['steps'];

export interface LiveWorkProgress {
  phase: WorkdayPhase;
  nextStep: WorkEventKey | null;
  workedMinutes: number;
  morningElapsedMinutes: number | null;
  lunchElapsedMinutes: number | null;
  afternoonElapsedMinutes: number | null;
  progressPercent: number;
}

export interface LiveWorkProgressOptions {
  nowHHMM: string;
  today: boolean;
  expectedDailyMinutes?: number;
  activeTimeOffStart?: string | null;
  summary?: DailySummary;
}

export interface WorkDayEvents {
  start: string | null;
  lunch: string | null;
  return: string | null;
  end: string | null;
}

export interface LocalTimeOffEntry {
  id: string;
  start: string;
  end: string;
  reason?: string;
  snackBreakEntryId?: string | null;
}

export interface LocalSnackBreakEntry {
  id: string;
  period: SnackPeriod;
  start: string;
  end: string | null;
  startIso: string;
  endIso: string | null;
}

export type SnackStartBlockReason =
  | 'locked'
  | 'zero_allowance'
  | 'workday_not_started'
  | 'workday_ended'
  | 'on_lunch'
  | 'morning_used'
  | 'limit_reached';

export const WORK_EVENT_ORDER: WorkEventKey[] = ['start', 'lunch', 'return', 'end'];
export const DEFAULT_EXPECTED_DAILY_MINUTES = 480;
export const DEFAULT_MIN_LUNCH_MINUTES = 60;
export const DEFAULT_TOLERANCE_MINUTES = 12;
export const DEFAULT_WORKING_DAYS = [1, 2, 3, 4, 5];
export const DEFAULT_SNACK_BREAK_MODE: SnackBreakMode = 'TWO_PERIODS';
export const DEFAULT_SNACK_BREAK_MINUTES = 15;
export const TIME_OFF_REASON_MAX_LENGTH = 100;
export const EMPTY_TIME_DISPLAY = '--:--';

export interface DailySummary {
  morningMinutes: number | null;
  lunchMinutes: number | null;
  afternoonMinutes: number | null;
  snackMinutes: number;
  timeOffMinutes: number;
  workedMinutes: number | null;
  extraMinutes: number;
  owedMinutes: number;
  nonWorkingDay: boolean;
}

export interface DailySummaryOptions {
  expectedDailyMinutes?: number;
  workingDays?: number[];
  minOvertimeMinutes?: number;
  minOwedMinutes?: number;
}

const SUNDAY_ISO_DAY = 7;

const MINUTES_PER_HOUR = 60;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_DAY = 1440;
const NOON_HOUR = 12;
const MAX_HOUR_24 = 23;
const MAX_MINUTE = 59;
const HHMM_REGEX = /^\d{2}:\d{2}$/;

export function getTodayWorkDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function localHHMMToIso(workDate: string, hhmm: string): string {
  const [year, month, day] = workDate.split('-').map(Number);
  const [hour, minute] = hhmm.split(':').map(Number);
  return new Date(year, month - 1, day, hour, minute, 0, 0).toISOString();
}

export function buildTimestampOnWorkDate(
  workDate: string,
  referenceNow: Date = new Date(),
): string {
  if (workDate === getTodayWorkDate(referenceNow)) return referenceNow.toISOString();

  const [year, month, day] = workDate.split('-').map(Number);
  return new Date(
    year,
    month - 1,
    day,
    referenceNow.getHours(),
    referenceNow.getMinutes(),
    referenceNow.getSeconds(),
    referenceNow.getMilliseconds(),
  ).toISOString();
}

export function isoToLocalHHMM(iso: string | null): string | null {
  if (!iso) return null;

  const parsed = new Date(iso);

  if (Number.isNaN(parsed.getTime())) return null;

  return getCurrentTimeHHMM(parsed);
}

export function getCurrentTimeHHMM(date: Date = new Date()): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function toMinutes(time: string): number {
  if (!time || !HHMM_REGEX.test(time)) return -1;

  const [hourStr, minuteStr] = time.split(':');
  const hours = Number(hourStr);
  const minutes = Number(minuteStr);

  if (
    Number.isNaN(hours) ||
    Number.isNaN(minutes) ||
    hours < 0 ||
    hours > MAX_HOUR_24 ||
    minutes < 0 ||
    minutes > MAX_MINUTE
  )
    return -1;

  return hours * MINUTES_PER_HOUR + minutes;
}

export function formatMinutesToHHMM(totalMinutes: number): string {
  const normalized = ((totalMinutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const hours = String(Math.floor(normalized / MINUTES_PER_HOUR)).padStart(2, '0');
  const minutes = String(normalized % MINUTES_PER_HOUR).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function formatDisplayTime(hhmm: string | null, format: TimeFormat): string {
  if (!hhmm) return EMPTY_TIME_DISPLAY;

  const totalMinutes = toMinutes(hhmm);

  if (totalMinutes === -1) return hhmm;

  if (format === '24h') return hhmm;

  const hours24 = Math.floor(totalMinutes / MINUTES_PER_HOUR);
  const minutes = totalMinutes % MINUTES_PER_HOUR;
  const period = hours24 >= NOON_HOUR ? 'PM' : 'AM';
  const hours12 = hours24 % NOON_HOUR === 0 ? NOON_HOUR : hours24 % NOON_HOUR;

  return `${String(hours12).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${period}`;
}

export function formatDuration(minutes: number): string {
  if (minutes <= 0) return '0m';

  const hrs = Math.floor(minutes / MINUTES_PER_HOUR);
  const mins = minutes % MINUTES_PER_HOUR;

  if (hrs === 0) return `${mins}m`;

  if (mins === 0) return `${hrs}h`;

  return `${hrs}h ${mins}m`;
}

export function calculateSnackMinutes(snackBreaks: LocalSnackBreakEntry[]): number {
  let total = 0;

  for (const entry of snackBreaks) {
    if (!entry.end) continue;

    const startMin = toMinutes(entry.start);
    const endMin = toMinutes(entry.end);

    if (startMin !== -1 && endMin !== -1 && endMin > startMin)
      total += endMin - startMin;
  }

  return total;
}

export function formatCountdownMMSS(remainingSeconds: number): string {
  const wholeSeconds = Math.trunc(remainingSeconds);
  const prefix = wholeSeconds < 0 ? '-' : '';
  const absSeconds = Math.abs(wholeSeconds);
  const mins = Math.floor(absSeconds / SECONDS_PER_MINUTE);
  const secs = absSeconds % SECONDS_PER_MINUTE;
  return `${prefix}${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getSnackBreakStartBlockReason(
  events: WorkDayEvents,
  snackBreaks: LocalSnackBreakEntry[],
  snackBreakMode: SnackBreakMode,
  snackBreakMinutes: number,
  locked: boolean,
): SnackStartBlockReason | null {
  if (locked) return 'locked';

  if (snackBreakMinutes <= 0) return 'zero_allowance';

  if (!events.start) return 'workday_not_started';

  if (events.end !== null) return 'workday_ended';

  if (events.lunch !== null && events.return === null) return 'on_lunch';

  if (snackBreakMode === 'SINGLE_PERIOD')
    return snackBreaks.length >= 1 ? 'limit_reached' : null;

  if (snackBreaks.length >= 2) return 'limit_reached';

  const currentPeriod: SnackPeriod = events.return !== null ? 'AFTERNOON' : 'MORNING';
  const periodUsed = snackBreaks.some(entry => entry.period === currentPeriod);

  if (!periodUsed) return null;

  return currentPeriod === 'MORNING' ? 'morning_used' : 'limit_reached';
}

export function getEventsToClear(events: WorkDayEvents, target: WorkEventKey): WorkEventKey[] {
  const startIndex = WORK_EVENT_ORDER.indexOf(target);

  if (startIndex === -1) return [];

  return WORK_EVENT_ORDER.slice(startIndex).filter(key => events[key] !== null);
}

export function clearWorkEventAndFollowing(
  events: WorkDayEvents,
  target: WorkEventKey,
): WorkDayEvents {
  const startIndex = WORK_EVENT_ORDER.indexOf(target);

  if (startIndex === -1) return events;

  const updated: WorkDayEvents = { ...events };

  for (const key of WORK_EVENT_ORDER.slice(startIndex))
    updated[key] = null;

  return updated;
}

export function validateWorkEvents(
  events: WorkDayEvents,
  minLunchMinutes: number = DEFAULT_MIN_LUNCH_MINUTES,
  messages: TimeTrackingValidationMessages = enUS.dashboard.validation,
  stepLabels: WorkStepLabels = enUS.dashboard.steps,
): string | null {
  const startMin = events.start ? toMinutes(events.start) : null;
  const lunchMin = events.lunch ? toMinutes(events.lunch) : null;
  const returnMin = events.return ? toMinutes(events.return) : null;
  const endMin = events.end ? toMinutes(events.end) : null;

  if (events.start && startMin === -1)
    return interpolate(messages.invalidTime, { step: stepLabels.start });

  if (events.lunch && lunchMin === -1)
    return interpolate(messages.invalidTime, { step: stepLabels.lunch });

  if (events.return && returnMin === -1)
    return interpolate(messages.invalidTime, { step: stepLabels.return });

  if (events.end && endMin === -1)
    return interpolate(messages.invalidTime, { step: stepLabels.end });

  if (startMin !== null && lunchMin !== null && startMin >= lunchMin)
    return messages.startBeforeLunch;

  if (startMin !== null && returnMin !== null && startMin >= returnMin)
    return messages.startBeforeReturn;

  if (startMin !== null && endMin !== null && startMin >= endMin)
    return messages.startBeforeEnd;

  if (lunchMin !== null && returnMin !== null) {
    if (lunchMin >= returnMin)
      return messages.lunchBeforeReturn;

    if (returnMin - lunchMin < minLunchMinutes)
      return interpolate(messages.minLunchDuration, { duration: formatDuration(minLunchMinutes) });
  }

  if (lunchMin !== null && endMin !== null && lunchMin >= endMin)
    return messages.lunchBeforeEnd;

  if (returnMin !== null && endMin !== null && returnMin >= endMin)
    return messages.returnBeforeEnd;

  return null;
}

export function validateTimeOffEntry(
  candidate: { start: string; end: string },
  events: WorkDayEvents,
  existingEntries: LocalTimeOffEntry[],
  messages: TimeTrackingValidationMessages = enUS.dashboard.validation,
): string | null {
  if (!candidate.start) return messages.timeOffStartRequired;
  if (!candidate.end) return messages.timeOffEndRequired;

  const startMin = toMinutes(candidate.start);
  const endMin = toMinutes(candidate.end);

  if (startMin === -1 || endMin === -1)
    return messages.timeOffInvalidRangeFormat;

  if (startMin >= endMin)
    return messages.timeOffStartBeforeEnd;

  if (!events.start)
    return messages.timeOffNeedWorkStart;

  const workStartMin = toMinutes(events.start);

  if (startMin < workStartMin)
    return messages.timeOffAfterWorkStart;

  if (events.end && endMin > toMinutes(events.end))
    return messages.timeOffBeforeWorkEnd;

  const lunchMin = events.lunch ? toMinutes(events.lunch) : null;
  const returnMin = events.return ? toMinutes(events.return) : null;

  if (lunchMin !== null && returnMin !== null) {
    const overlapsLunch = startMin < returnMin && endMin > lunchMin;

    if (overlapsLunch) return messages.timeOffOverlapLunch;
  } else if (lunchMin !== null && endMin > lunchMin)
    return messages.timeOffBeforeLunch;

  for (const entry of existingEntries) {
    const existingStart = toMinutes(entry.start);
    const existingEnd = toMinutes(entry.end);

    if (startMin < existingEnd && endMin > existingStart)
      return messages.timeOffOverlapExisting;
  }

  return null;
}

export function calculateExpectedFinish(
  events: WorkDayEvents,
  timeOffs: LocalTimeOffEntry[],
  expectedDailyMinutes: number = DEFAULT_EXPECTED_DAILY_MINUTES,
  minLunchMinutes: number = DEFAULT_MIN_LUNCH_MINUTES,
): string | null {
  if (!events.start || !events.lunch || !events.return || events.end) return null;

  const startMin = toMinutes(events.start);
  const lunchMin = toMinutes(events.lunch);
  const returnMin = toMinutes(events.return);

  if (startMin === -1 || lunchMin === -1 || returnMin === -1) return null;

  const lunchDuration = Math.max(minLunchMinutes, returnMin - lunchMin);
  let totalTimeOff = 0;

  for (const entry of timeOffs) {
    const duration = toMinutes(entry.end) - toMinutes(entry.start);

    if (duration > 0) totalTimeOff += duration;
  }

  return formatMinutesToHHMM(startMin + expectedDailyMinutes + lunchDuration + totalTimeOff);
}

function getIsoWeekdayFromWorkDate(workDate: string): number {
  const [year, month, day] = workDate.split('-').map(Number);
  const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return utcDay === 0 ? SUNDAY_ISO_DAY : utcDay;
}

export function calculateDailySummary(
  events: WorkDayEvents,
  timeOffs: LocalTimeOffEntry[],
  workDate: string,
  options: DailySummaryOptions = {},
  snackBreaks: LocalSnackBreakEntry[] = [],
): DailySummary {
  const expectedDailyMinutes = options.expectedDailyMinutes ?? DEFAULT_EXPECTED_DAILY_MINUTES;
  const workingDays = options.workingDays ?? DEFAULT_WORKING_DAYS;
  const minOvertimeMinutes = options.minOvertimeMinutes ?? DEFAULT_TOLERANCE_MINUTES;
  const minOwedMinutes = options.minOwedMinutes ?? DEFAULT_TOLERANCE_MINUTES;

  const startMin = events.start ? toMinutes(events.start) : -1;
  const lunchMin = events.lunch ? toMinutes(events.lunch) : -1;
  const returnMin = events.return ? toMinutes(events.return) : -1;
  const endMin = events.end ? toMinutes(events.end) : -1;

  let morningTimeOff = 0;
  let afternoonTimeOff = 0;
  let totalTimeOff = 0;

  for (const entry of timeOffs) {
    const entryStart = toMinutes(entry.start);
    const entryEnd = toMinutes(entry.end);

    if (entryStart === -1 || entryEnd === -1 || entryEnd <= entryStart) continue;

    const duration = entryEnd - entryStart;
    totalTimeOff += duration;

    if (lunchMin !== -1 && entryEnd <= lunchMin) morningTimeOff += duration;
    else if (returnMin !== -1 && entryStart >= returnMin) afternoonTimeOff += duration;
  }

  const morningMinutes =
    startMin !== -1 && lunchMin !== -1
      ? Math.max(0, lunchMin - startMin - morningTimeOff)
      : null;

  const lunchMinutes =
    lunchMin !== -1 && returnMin !== -1 ? Math.max(0, returnMin - lunchMin) : null;

  const afternoonMinutes =
    returnMin !== -1 && endMin !== -1
      ? Math.max(0, endMin - returnMin - afternoonTimeOff)
      : null;

  let workedMinutes: number | null = null;

  if (startMin !== -1 && endMin !== -1) {
    const lunchDeduction = lunchMinutes ?? 0;
    workedMinutes = Math.max(0, endMin - startMin - lunchDeduction - totalTimeOff);
  } else if (morningMinutes !== null)
    workedMinutes = morningMinutes;

  const isoDay = getIsoWeekdayFromWorkDate(workDate);
  const scheduledWorkingDay = workingDays.includes(isoDay);
  let extraMinutes = 0;
  let owedMinutes = 0;

  if (startMin !== -1 && endMin !== -1 && workedMinutes !== null) {
    const expectedForDay = scheduledWorkingDay ? expectedDailyMinutes : 0;
    const diff = workedMinutes - expectedForDay;

    if (diff > minOvertimeMinutes) extraMinutes = diff;
    else if (diff < 0 && Math.abs(diff) > minOwedMinutes) owedMinutes = Math.abs(diff);
  }

  return {
    morningMinutes,
    lunchMinutes,
    afternoonMinutes,
    snackMinutes: calculateSnackMinutes(snackBreaks),
    timeOffMinutes: totalTimeOff,
    workedMinutes,
    extraMinutes,
    owedMinutes,
    nonWorkingDay: !scheduledWorkingDay,
  };
}

export type ScheduledTimeConfig = Pick<
  WorkScheduleDto,
  | 'expectedStartTime'
  | 'expectedLunchStart'
  | 'expectedLunchEnd'
  | 'expectedEndTime'
  | 'minLunchMinutes'
>;

export function getPreviousWorkEvent(step: WorkEventKey): WorkEventKey | null {
  const index = WORK_EVENT_ORDER.indexOf(step);

  if (index <= 0) return null;

  return WORK_EVENT_ORDER[index - 1];
}

export function getScheduledLunchDurationMinutes(
  schedule: Pick<
    WorkScheduleDto,
    'expectedLunchStart' | 'expectedLunchEnd' | 'minLunchMinutes'
  > | null,
): number {
  const minLunch = schedule?.minLunchMinutes ?? DEFAULT_MIN_LUNCH_MINUTES;

  if (!schedule?.expectedLunchStart || !schedule?.expectedLunchEnd) return minLunch;

  const startMin = toMinutes(schedule.expectedLunchStart);
  const endMin = toMinutes(schedule.expectedLunchEnd);

  if (startMin === -1 || endMin === -1 || endMin <= startMin) return minLunch;

  return Math.max(endMin - startMin, minLunch);
}

export function resolveScheduledStepTime(
  step: WorkEventKey,
  events: WorkDayEvents,
  schedule: ScheduledTimeConfig | null,
): string | null {
  if (!schedule) return null;

  switch (step) {
    case 'start':
      return toMinutes(schedule.expectedStartTime) !== -1 ? schedule.expectedStartTime : null;
    case 'lunch':
      return schedule.expectedLunchStart && toMinutes(schedule.expectedLunchStart) !== -1
        ? schedule.expectedLunchStart
        : null;
    case 'return': {
      if (!events.lunch) return null;

      const lunchMin = toMinutes(events.lunch);

      if (lunchMin === -1) return null;

      const returnMin = lunchMin + getScheduledLunchDurationMinutes(schedule);

      if (returnMin >= MINUTES_PER_DAY) return null;

      return formatMinutesToHHMM(returnMin);
    }
    case 'end':
      return toMinutes(schedule.expectedEndTime) !== -1 ? schedule.expectedEndTime : null;
  }
}

export function getNextPendingEvent(events: WorkDayEvents): WorkEventKey | null {
  if (events.end !== null) return null;

  return WORK_EVENT_ORDER.find(key => events[key] === null) ?? null;
}

export function formatWorkDateDDMMYYYY(workDate: string): string {
  const parts = workDate.split('-');

  if (parts.length !== 3) return workDate;

  const [year, month, day] = parts;

  if (!year || !month || !day) return workDate;

  return `${day}/${month}/${year}`;
}

export function formatLongWorkDate(workDate: string, locale: SupportedLocale): string {
  const [year, month, day] = workDate.split('-').map(Number);

  if (!year || !month || !day) return workDate;

  const formatted = new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));

  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function calculateLiveWorkProgress(
  events: WorkDayEvents,
  timeOffs: LocalTimeOffEntry[],
  workDate: string,
  options: LiveWorkProgressOptions,
): LiveWorkProgress {
  const expectedDailyMinutes = options.expectedDailyMinutes ?? DEFAULT_EXPECTED_DAILY_MINUTES;
  const targetMinutes = expectedDailyMinutes > 0 ? expectedDailyMinutes : DEFAULT_EXPECTED_DAILY_MINUTES;
  const summary =
    options.summary ??
    calculateDailySummary(events, timeOffs, workDate, { expectedDailyMinutes });
  const nextStep = getNextPendingEvent(events);

  if (events.end !== null) {
    const workedMinutes = summary.workedMinutes ?? 0;
    return {
      phase: 'completed',
      nextStep,
      workedMinutes,
      morningElapsedMinutes: summary.morningMinutes,
      lunchElapsedMinutes: summary.lunchMinutes,
      afternoonElapsedMinutes: summary.afternoonMinutes,
      progressPercent: Math.min(100, Math.max(0, Math.round((workedMinutes / targetMinutes) * 100))),
    };
  }

  if (events.start === null)
    return {
      phase: 'not_started',
      nextStep,
      workedMinutes: 0,
      morningElapsedMinutes: null,
      lunchElapsedMinutes: null,
      afternoonElapsedMinutes: null,
      progressPercent: 0,
    };

  if (!options.today) {
    let historicalPhase: WorkdayPhase = 'working_morning';

    if (events.return !== null) historicalPhase = 'working_afternoon';
    else if (events.lunch !== null) historicalPhase = 'on_lunch';

    const workedMinutes = summary.workedMinutes ?? 0;
    return {
      phase: historicalPhase,
      nextStep,
      workedMinutes,
      morningElapsedMinutes: summary.morningMinutes,
      lunchElapsedMinutes: summary.lunchMinutes,
      afternoonElapsedMinutes: summary.afternoonMinutes,
      progressPercent: Math.min(100, Math.max(0, Math.round((workedMinutes / targetMinutes) * 100))),
    };
  }

  const startMin = toMinutes(events.start);
  const lunchMin = events.lunch ? toMinutes(events.lunch) : -1;
  const returnMin = events.return ? toMinutes(events.return) : -1;
  const nowMin = toMinutes(options.nowHHMM);
  const activeTimeOffMin = options.activeTimeOffStart ? toMinutes(options.activeTimeOffStart) : -1;
  const effectiveNowMin =
    activeTimeOffMin !== -1 && nowMin !== -1
      ? Math.min(nowMin, activeTimeOffMin)
      : nowMin;

  let afternoonTimeOff = 0;
  let totalTimeOff = 0;

  for (const entry of timeOffs) {
    const entryStart = toMinutes(entry.start);
    const entryEnd = toMinutes(entry.end);

    if (entryStart === -1 || entryEnd === -1 || entryEnd <= entryStart) continue;

    const duration = entryEnd - entryStart;
    totalTimeOff += duration;

    if (returnMin !== -1 && entryStart >= returnMin) afternoonTimeOff += duration;
  }

  let phase: WorkdayPhase = 'working_morning';
  let workedMinutes = 0;
  let morningElapsedMinutes: number | null = summary.morningMinutes;
  let lunchElapsedMinutes: number | null = summary.lunchMinutes;
  let afternoonElapsedMinutes: number | null = summary.afternoonMinutes;

  if (returnMin !== -1 && effectiveNowMin !== -1) {
    phase = activeTimeOffMin !== -1 ? 'on_time_off' : 'working_afternoon';
    afternoonElapsedMinutes = Math.max(0, effectiveNowMin - returnMin - afternoonTimeOff);
    workedMinutes =
      lunchMin !== -1
        ? (summary.morningMinutes ?? 0) + afternoonElapsedMinutes
        : Math.max(0, effectiveNowMin - startMin - totalTimeOff);
  } else if (lunchMin !== -1 && nowMin !== -1) {
    phase = activeTimeOffMin !== -1 ? 'on_time_off' : 'on_lunch';
    lunchElapsedMinutes = Math.max(0, nowMin - lunchMin);
    workedMinutes = summary.morningMinutes ?? 0;
  } else if (startMin !== -1 && effectiveNowMin !== -1) {
    phase = activeTimeOffMin !== -1 ? 'on_time_off' : 'working_morning';
    morningElapsedMinutes = Math.max(0, effectiveNowMin - startMin - totalTimeOff);
    workedMinutes = morningElapsedMinutes;
  }

  const progressPercent = Math.min(
    100,
    Math.max(0, Math.round((workedMinutes / targetMinutes) * 100)),
  );

  return {
    phase,
    nextStep,
    workedMinutes,
    morningElapsedMinutes,
    lunchElapsedMinutes,
    afternoonElapsedMinutes,
    progressPercent,
  };
}
