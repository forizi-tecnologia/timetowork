import type { SupportedLocale } from '@/types/auth';
import type { MonthlyReportDayDto, MonthlyReportSummaryDto } from '@/types/work';
import { formatDuration } from './timeTracking';

export const EMPTY_DURATION_DISPLAY = '--';
export const ZERO_DURATION_DISPLAY = '0m';

export type BalanceTone = 'positive' | 'negative' | 'neutral' | 'muted';

export interface FormattedDayBalance {
  text: string;
  tone: BalanceTone;
}

export interface FormattedWorkDate {
  shortDate: string;
  weekday: string;
}

const MONTHS_PER_YEAR = 12;
const MS_PER_MINUTE = 60_000;
const ISO_TIMESTAMP_PATTERN =
  /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,6})?)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/;

export function diffEpochMinutesFromIso(startIso: string, endIso: string): number {
  if (!ISO_TIMESTAMP_PATTERN.test(startIso) || !ISO_TIMESTAMP_PATTERN.test(endIso)) return 0;

  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);

  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return 0;

  return Math.max(0, Math.floor(endMs / MS_PER_MINUTE) - Math.floor(startMs / MS_PER_MINUTE));
}

export function getCurrentYearMonth(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function shiftYearMonth(yearMonth: string, deltaMonths: number): string {
  const [yearPart, monthPart] = yearMonth.split('-').map(Number);

  if (!yearPart || !monthPart) return getCurrentYearMonth();

  const totalMonths = yearPart * MONTHS_PER_YEAR + (monthPart - 1) + deltaMonths;
  const nextYear = Math.floor(totalMonths / MONTHS_PER_YEAR);
  const nextMonth = ((totalMonths % MONTHS_PER_YEAR) + MONTHS_PER_YEAR) % MONTHS_PER_YEAR + 1;

  return `${nextYear}-${String(nextMonth).padStart(2, '0')}`;
}

export function formatMonthTitle(yearMonth: string, locale: SupportedLocale): string {
  const [year, month] = yearMonth.split('-').map(Number);

  if (!year || !month) return yearMonth;

  const formatted = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));

  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function formatWorkDateParts(workDate: string, locale: SupportedLocale): FormattedWorkDate {
  const [year, month, day] = workDate.split('-').map(Number);

  if (!year || !month || !day)
    return { shortDate: workDate, weekday: '' };

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  const shortDate = new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'UTC',
  }).format(utcDate);

  const rawWeekday = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    timeZone: 'UTC',
  }).format(utcDate);

  const weekday = rawWeekday.replace(/\.$/, '');
  return { shortDate, weekday: weekday.charAt(0).toUpperCase() + weekday.slice(1) };
}

export function formatOptionalDuration(minutes: number | null): string {
  if (minutes === null) return EMPTY_DURATION_DISPLAY;

  return formatDuration(minutes);
}

export function formatSignedBalance(minutes: number): string {
  if (minutes > 0) return `+${formatDuration(minutes)}`;

  if (minutes < 0) return `-${formatDuration(Math.abs(minutes))}`;

  return ZERO_DURATION_DISPLAY;
}

export function formatDayBalance(day: MonthlyReportDayDto): FormattedDayBalance {
  if (!day.completed || day.workedMinutes === null)
    return { text: EMPTY_DURATION_DISPLAY, tone: 'muted' };

  if (day.extraMinutes > 0)
    return { text: `+${formatDuration(day.extraMinutes)}`, tone: 'positive' };

  if (day.owedMinutes > 0)
    return { text: `-${formatDuration(day.owedMinutes)}`, tone: 'negative' };

  return { text: ZERO_DURATION_DISPLAY, tone: 'neutral' };
}

export function getDailyAverageMinutes(summary: MonthlyReportSummaryDto): number | null {
  if (summary.completedDays <= 0) return null;

  return Math.round(summary.totalWorkedMinutes / summary.completedDays);
}
