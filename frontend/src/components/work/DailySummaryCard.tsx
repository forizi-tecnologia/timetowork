import { CalendarRange, Clock } from 'lucide-react';
import { Card, CardContent } from '@/components/ui';
import { useI18n } from '@/hooks/useI18n';
import { interpolate } from '@/locales';
import type { SupportedLocale } from '@/types/auth';
import type { WorkBalanceDto } from '@/types/work';
import { formatDuration, type DailySummary } from '@/utils/timeTracking';

export interface DailySummaryCardProps {
  daily: DailySummary;
  selectedDate: string;
  balance: WorkBalanceDto | null;
}

const ZERO_DURATION = '0m';

const NEUTRAL_VALUE_CLASS = 'text-slate-900 dark:text-slate-100';
const MUTED_VALUE_CLASS = 'text-slate-400 dark:text-slate-500';
const EXTRA_VALUE_CLASS = 'text-emerald-600 dark:text-emerald-400';
const OWED_VALUE_CLASS = 'text-amber-600 dark:text-amber-400';

function formatSummaryDuration(minutes: number | null): { value: string; toneClass: string } {
  if (minutes === null || minutes <= 0)
    return { value: ZERO_DURATION, toneClass: MUTED_VALUE_CLASS };

  return { value: formatDuration(minutes), toneClass: NEUTRAL_VALUE_CLASS };
}

function formatMonthLabel(workDate: string, locale: SupportedLocale): string {
  const [year, month] = workDate.split('-').map(Number);

  if (!year || !month) return workDate.slice(0, 7);

  const formatted = new Intl.DateTimeFormat(locale, {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));

  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function DailySummaryCard({
  daily,
  selectedDate,
  balance,
}: DailySummaryCardProps) {
  const { locale, t } = useI18n();
  const monthLabel = formatMonthLabel(balance?.month ?? selectedDate, locale);

  const dailyTimeOffLabel =
    daily.timeOffMinutes > 0 ? formatDuration(daily.timeOffMinutes) : ZERO_DURATION;
  const dailyTimeOffClass = daily.timeOffMinutes > 0 ? NEUTRAL_VALUE_CLASS : MUTED_VALUE_CLASS;
  const dailyExtraLabel =
    daily.extraMinutes > 0 ? `+${formatDuration(daily.extraMinutes)}` : ZERO_DURATION;
  const dailyOwedLabel =
    daily.owedMinutes > 0 ? formatDuration(daily.owedMinutes) : ZERO_DURATION;
  const dailyExtraClass = daily.extraMinutes > 0 ? EXTRA_VALUE_CLASS : MUTED_VALUE_CLASS;
  const dailyOwedClass = daily.owedMinutes > 0 ? OWED_VALUE_CLASS : MUTED_VALUE_CLASS;

  const monthlyExtra = balance?.extraMinutes ?? 0;
  const monthlyOwed = balance?.owedMinutes ?? 0;
  const monthlyDays = balance?.completedDays ?? 0;
  const monthlyExtraLabel = monthlyExtra > 0 ? `+${formatDuration(monthlyExtra)}` : ZERO_DURATION;
  const monthlyOwedLabel = monthlyOwed > 0 ? formatDuration(monthlyOwed) : ZERO_DURATION;
  const monthlyExtraClass = monthlyExtra > 0 ? EXTRA_VALUE_CLASS : MUTED_VALUE_CLASS;
  const monthlyOwedClass = monthlyOwed > 0 ? OWED_VALUE_CLASS : MUTED_VALUE_CLASS;
  const monthlyDaysLabel =
    monthlyDays === 1
      ? t.dashboard.summary.oneDay
      : interpolate(t.dashboard.summary.manyDays, { count: monthlyDays });

  const morningMetric = formatSummaryDuration(daily.morningMinutes);
  const lunchMetric = formatSummaryDuration(daily.lunchMinutes);
  const afternoonMetric = formatSummaryDuration(daily.afternoonMinutes);
  const workedMetric = formatSummaryDuration(daily.workedMinutes);

  const dailyMetrics = [
    { key: 'morning', label: t.dashboard.summary.morning, ...morningMetric },
    { key: 'lunch', label: t.dashboard.summary.lunch, ...lunchMetric },
    { key: 'afternoon', label: t.dashboard.summary.afternoon, ...afternoonMetric },
    { key: 'timeOff', label: t.dashboard.summary.timeOff, value: dailyTimeOffLabel, toneClass: dailyTimeOffClass },
    { key: 'worked', label: t.dashboard.summary.worked, ...workedMetric },
    { key: 'extra', label: t.dashboard.summary.extra, value: dailyExtraLabel, toneClass: dailyExtraClass },
    { key: 'owed', label: t.dashboard.summary.owed, value: dailyOwedLabel, toneClass: dailyOwedClass },
  ];

  return (
    <Card>
      <CardContent className="grid gap-5 py-4 lg:grid-cols-[minmax(0,1fr)_240px] lg:divide-x lg:divide-slate-100 dark:lg:divide-slate-800/80">
        <div className="space-y-3 lg:pr-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Clock className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            <span>{t.dashboard.summary.title}</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
            {dailyMetrics.map(metric => (
              <div
                key={metric.key}
                className="rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-2 dark:border-slate-800/80 dark:bg-obsidian-950/60"
              >
                <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {metric.label}
                </p>
                <p className={`mt-0.5 text-sm font-semibold tabular-nums ${metric.toneClass}`}>
                  {metric.value}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-3 border-t border-slate-100 pt-4 lg:border-t-0 lg:pl-1 lg:pt-0 dark:border-slate-800/80">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <CalendarRange className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              <span className="truncate">{monthLabel}</span>
            </div>
            <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
              {monthlyDaysLabel}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-2 dark:border-slate-800/80 dark:bg-obsidian-950/60">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {t.dashboard.summary.extra}
              </p>
              <p className={`mt-0.5 text-sm font-semibold tabular-nums ${monthlyExtraClass}`}>
                {monthlyExtraLabel}
              </p>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-2 dark:border-slate-800/80 dark:bg-obsidian-950/60">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {t.dashboard.summary.owed}
              </p>
              <p className={`mt-0.5 text-sm font-semibold tabular-nums ${monthlyOwedClass}`}>
                {monthlyOwedLabel}
              </p>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
