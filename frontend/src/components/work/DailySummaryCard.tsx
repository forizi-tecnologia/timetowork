import { CalendarOff, Clock } from 'lucide-react';
import { Card, CardContent } from '@/components/ui';
import { useI18n } from '@/hooks/useI18n';
import { formatDuration, type DailySummary, type LiveWorkProgress } from '@/utils/timeTracking';

export interface DailySummaryCardProps {
  daily: DailySummary;
  liveProgress?: LiveWorkProgress;
  snackActive?: boolean;
  onOpenSnackModal?: () => void;
}

const ZERO_DURATION = '0m';

const NEUTRAL_VALUE_CLASS = 'text-slate-900 dark:text-slate-100';
const MUTED_VALUE_CLASS = 'text-slate-400 dark:text-slate-500';
const LIVE_VALUE_CLASS = 'text-sky-700 dark:text-sky-300';
const EXTRA_VALUE_CLASS = 'text-emerald-600 dark:text-emerald-400';
const OWED_VALUE_CLASS = 'text-amber-600 dark:text-amber-400';

function formatSummaryDuration(
  minutes: number | null,
  active = false,
): { value: string; toneClass: string } {
  if (minutes === null || minutes <= 0)
    return {
      value: ZERO_DURATION,
      toneClass: active ? LIVE_VALUE_CLASS : MUTED_VALUE_CLASS,
    };

  return {
    value: formatDuration(minutes),
    toneClass: active ? LIVE_VALUE_CLASS : NEUTRAL_VALUE_CLASS,
  };
}

export function DailySummaryCard({
  daily,
  liveProgress,
  snackActive = false,
  onOpenSnackModal,
}: DailySummaryCardProps) {
  const { t } = useI18n();
  const phase = liveProgress?.phase;

  const morningActive = phase === 'working_morning';
  const lunchActive = phase === 'on_lunch';
  const afternoonActive = phase === 'working_afternoon';
  const workedActive =
    phase === 'working_morning' ||
    phase === 'on_lunch' ||
    phase === 'working_afternoon' ||
    phase === 'on_time_off';

  const morningValue =
    morningActive && liveProgress?.morningElapsedMinutes !== null && liveProgress?.morningElapsedMinutes !== undefined
      ? liveProgress.morningElapsedMinutes
      : daily.morningMinutes;
  const lunchValue =
    lunchActive && liveProgress?.lunchElapsedMinutes !== null && liveProgress?.lunchElapsedMinutes !== undefined
      ? liveProgress.lunchElapsedMinutes
      : daily.lunchMinutes;
  const afternoonValue =
    afternoonActive && liveProgress?.afternoonElapsedMinutes !== null && liveProgress?.afternoonElapsedMinutes !== undefined
      ? liveProgress.afternoonElapsedMinutes
      : daily.afternoonMinutes;
  const workedValue =
    workedActive && liveProgress !== undefined ? liveProgress.workedMinutes : daily.workedMinutes;

  const morningMetric = formatSummaryDuration(morningValue, morningActive);
  const lunchMetric = formatSummaryDuration(lunchValue, lunchActive);
  const afternoonMetric = formatSummaryDuration(afternoonValue, afternoonActive);
  const snackMetric = formatSummaryDuration(daily.snackMinutes, snackActive);
  const workedMetric = formatSummaryDuration(workedValue, workedActive);

  const dailyTimeOffLabel =
    daily.timeOffMinutes > 0 ? formatDuration(daily.timeOffMinutes) : ZERO_DURATION;
  const dailyTimeOffClass = daily.timeOffMinutes > 0 ? NEUTRAL_VALUE_CLASS : MUTED_VALUE_CLASS;
  const dailyExtraLabel =
    daily.extraMinutes > 0 ? `+${formatDuration(daily.extraMinutes)}` : ZERO_DURATION;
  const dailyOwedLabel =
    daily.owedMinutes > 0 ? formatDuration(daily.owedMinutes) : ZERO_DURATION;
  const dailyExtraClass = daily.extraMinutes > 0 ? EXTRA_VALUE_CLASS : MUTED_VALUE_CLASS;
  const dailyOwedClass = daily.owedMinutes > 0 ? OWED_VALUE_CLASS : MUTED_VALUE_CLASS;

  const dailyMetrics = [
    {
      key: 'morning',
      label: t.dashboard.summary.morning,
      active: morningActive,
      ...morningMetric,
    },
    {
      key: 'lunch',
      label: t.dashboard.summary.lunch,
      active: lunchActive,
      ...lunchMetric,
    },
    {
      key: 'afternoon',
      label: t.dashboard.summary.afternoon,
      active: afternoonActive,
      ...afternoonMetric,
    },
    {
      key: 'snackBreak',
      label: t.dashboard.summary.snackBreak,
      active: snackActive,
      ...snackMetric,
    },
    {
      key: 'timeOff',
      label: t.dashboard.summary.timeOff,
      active: false,
      value: dailyTimeOffLabel,
      toneClass: dailyTimeOffClass,
    },
    {
      key: 'worked',
      label: t.dashboard.summary.worked,
      active: workedActive,
      ...workedMetric,
    },
    {
      key: 'extra',
      label: t.dashboard.summary.extra,
      active: false,
      value: dailyExtraLabel,
      toneClass: dailyExtraClass,
    },
    {
      key: 'owed',
      label: t.dashboard.summary.owed,
      active: false,
      value: dailyOwedLabel,
      toneClass: dailyOwedClass,
    },
  ];

  return (
    <Card>
      <CardContent className="space-y-3 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Clock className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            <span>{t.dashboard.summary.title}</span>
          </div>

          {daily.nonWorkingDay && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-0.5 text-xs font-medium text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-300">
              <CalendarOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t.dashboard.summary.nonWorkingDayBadge}</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
          {dailyMetrics.map(metric => {
            const tileClass = metric.active
              ? 'border-sky-200 bg-sky-50/70 dark:border-sky-500/40 dark:bg-sky-500/10'
              : 'border-slate-100 bg-slate-50/70 dark:border-slate-800/80 dark:bg-obsidian-950/60';
            const baseTileClass = `flex flex-col items-start justify-start rounded-xl border px-3 py-2.5 text-left ${tileClass}`;
            const content = (
              <>
                <p className="w-full truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {metric.label}
                </p>
                <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
                  <p className={`text-base font-bold tabular-nums ${metric.toneClass}`}>
                    {metric.value}
                  </p>
                  {metric.active && (
                    <span className="text-[10px] font-medium text-sky-600 dark:text-sky-300">
                      ({t.dashboard.summary.inProgress})
                    </span>
                  )}
                </div>
              </>
            );

            if (metric.key === 'snackBreak' && onOpenSnackModal)
              return (
                <button
                  key={metric.key}
                  type="button"
                  onClick={onOpenSnackModal}
                  className={`w-full transition-colors hover:border-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:hover:border-sky-500/50 ${baseTileClass}`}
                >
                  {content}
                </button>
              );

            return (
              <div key={metric.key} className={baseTileClass}>
                {content}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
