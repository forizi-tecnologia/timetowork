import { CalendarRange } from 'lucide-react';
import { Card, CardContent } from '@/components/ui';
import { useI18n } from '@/hooks/useI18n';
import { interpolate } from '@/locales';
import type { SupportedLocale } from '@/types/auth';
import type { WorkBalanceDto } from '@/types/work';
import { formatDuration } from '@/utils/timeTracking';

export interface MonthlySummaryCardProps {
  selectedDate: string;
  balance: WorkBalanceDto | null;
}

const ZERO_DURATION = '0m';

const MUTED_VALUE_CLASS = 'text-slate-400 dark:text-slate-500';
const EXTRA_VALUE_CLASS = 'text-emerald-600 dark:text-emerald-400';
const OWED_VALUE_CLASS = 'text-amber-600 dark:text-amber-400';

function formatMonthLabel(workDate: string, locale: SupportedLocale): string {
  const [year, month] = workDate.split('-').map(Number);

  if (!year || !month) return workDate.slice(0, 7);

  const formatted = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));

  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function MonthlySummaryCard({ selectedDate, balance }: MonthlySummaryCardProps) {
  const { locale, t } = useI18n();
  const monthLabel = formatMonthLabel(balance?.month ?? selectedDate, locale);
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

  return (
    <Card className="flex flex-col justify-between">
      <CardContent className="space-y-3 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <CalendarRange className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            <span className="truncate">
              {t.dashboard.summary.monthlyTitle} · {monthLabel}
            </span>
          </div>
          <span className="shrink-0 rounded-full border border-slate-200/80 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:border-slate-700/80 dark:bg-obsidian-950/60 dark:text-slate-400">
            {monthlyDaysLabel}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800/80 dark:bg-obsidian-950/60">
            <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {t.dashboard.summary.extra}
            </p>
            <p className={`mt-1 text-base font-bold tabular-nums ${monthlyExtraClass}`}>
              {monthlyExtraLabel}
            </p>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800/80 dark:bg-obsidian-950/60">
            <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {t.dashboard.summary.owed}
            </p>
            <p className={`mt-1 text-base font-bold tabular-nums ${monthlyOwedClass}`}>
              {monthlyOwedLabel}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
