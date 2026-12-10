import {
  CalendarX2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FileDown,
} from 'lucide-react';
import { Fragment, useContext, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui';
import { AuthContext } from '@/hooks/useAuth';
import { useI18n } from '@/hooks/useI18n';
import { useLoading } from '@/hooks/useLoading';
import { useNotification } from '@/hooks/useNotification';
import { usePreferences } from '@/hooks/usePreferences';
import { interpolate } from '@/locales';
import { reportService } from '@/services/reportService';
import type { MonthlyReportDayDto, MonthlyReportDto } from '@/types/work';
import { downloadHtmlReport, generateMonthlyHtmlReport } from '@/utils/htmlReportGenerator';
import {
  formatDayBalance,
  formatMonthTitle,
  formatOptionalDuration,
  formatSignedBalance,
  formatWorkDateParts,
  getCurrentYearMonth,
  getDailyAverageMinutes,
  shiftYearMonth,
  ZERO_DURATION_DISPLAY,
  type BalanceTone,
} from '@/utils/reportFormatting';
import { formatDisplayTime, formatDuration, isoToLocalHHMM, toMinutes } from '@/utils/timeTracking';

const YEAR_MONTH_REGEX = /^\d{4}-\d{2}$/;

const BALANCE_TONE_CLASSES: Record<BalanceTone, string> = {
  positive: 'text-emerald-600 dark:text-emerald-400',
  negative: 'text-amber-600 dark:text-amber-400',
  neutral: 'text-slate-900 dark:text-slate-100',
  muted: 'text-slate-400 dark:text-slate-500',
};

function getTimeOffDurationLabel(startIso: string, endIso: string): string {
  const startHHMM = isoToLocalHHMM(startIso);
  const endHHMM = isoToLocalHHMM(endIso);
  const startMin = startHHMM ? toMinutes(startHHMM) : -1;
  const endMin = endHHMM ? toMinutes(endHHMM) : -1;

  if (startMin === -1 || endMin === -1 || endMin <= startMin) return ZERO_DURATION_DISPLAY;

  return formatDuration(endMin - startMin);
}

function getNetBalanceTone(netMinutes: number): BalanceTone {
  if (netMinutes > 0) return 'positive';

  if (netMinutes < 0) return 'negative';

  return 'neutral';
}

export function ReportsPage() {
  const authContext = useContext(AuthContext);
  const notification = useNotification();
  const { showLoading, hideLoading } = useLoading();
  const { timeFormat } = usePreferences();
  const { locale, t, translateApiError } = useI18n();
  const i18nRef = useRef({ t, translateApiError });

  useEffect(() => {
    i18nRef.current = { t, translateApiError };
  }, [t, translateApiError]);

  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentYearMonth());
  const [report, setReport] = useState<MonthlyReportDto | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [generating, setGenerating] = useState<boolean>(false);
  const [expandedDates, setExpandedDates] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;

    async function loadMonthlyReport() {
      const { t: dict, translateApiError: translateError } = i18nRef.current;
      setLoading(true);
      setExpandedDates({});
      showLoading(dict.reports.loadingMessage);

      try {
        const data = await reportService.getMonthlyReport(selectedMonth);

        if (!active) return;

        setReport(data);
      } catch (error) {
        if (!active) return;

        setReport(null);
        notification.error(
          dict.reports.loadErrorTitle,
          translateError(error, dict.reports.loadErrorFallback),
        );
      } finally {
        if (active) {
          setLoading(false);
          hideLoading();
        }
      }
    }

    void loadMonthlyReport();
    return () => {
      active = false;
    };
  }, [selectedMonth, showLoading, hideLoading, notification]);

  function handleMonthInputChange(event: ChangeEvent<HTMLInputElement>): void {
    const value = event.target.value;

    if (YEAR_MONTH_REGEX.test(value)) setSelectedMonth(value);
  }

  function handlePreviousMonth(): void {
    setSelectedMonth(prev => shiftYearMonth(prev, -1));
  }

  function handleNextMonth(): void {
    setSelectedMonth(prev => shiftYearMonth(prev, 1));
  }

  function toggleRowDetails(workDate: string): void {
    setExpandedDates(prev => ({
      ...prev,
      [workDate]: !prev[workDate],
    }));
  }

  function handleGenerateHtmlReport(): void {
    if (!report || report.days.length === 0 || generating) return;

    setGenerating(true);

    try {
      const htmlContent = generateMonthlyHtmlReport(report, {
        locale,
        timeFormat,
        userName: authContext?.user?.name,
        labels: t.reports,
      });

      downloadHtmlReport(`timetowork-report-${report.month}.html`, htmlContent);
      notification.success(t.reports.generatedNotification);
    } catch (error) {
      notification.error(
        t.reports.generateErrorTitle,
        translateApiError(error, t.reports.loadErrorFallback),
      );
    } finally {
      setGenerating(false);
    }
  }

  const monthTitle = formatMonthTitle(report?.month ?? selectedMonth, locale);
  const days = report?.days ?? [];
  const summary = report?.summary;
  const hasDays = days.length > 0;
  const dailyAverageMinutes = summary ? getDailyAverageMinutes(summary) : null;
  const netBalanceTone = summary ? getNetBalanceTone(summary.netMinutes) : 'neutral';

  const completedDaysLabel = summary
    ? summary.completedDays === 1
      ? t.reports.summary.oneDay
      : interpolate(t.reports.summary.manyDays, { count: summary.completedDays })
    : t.reports.summary.manyDays.replace('{count}', '0');

  const recordedDaysSubtitle = summary
    ? interpolate(t.reports.summary.recordedOfTotal, {
        completed: summary.completedDays,
        recorded: summary.recordedDays,
      })
    : '';

  const netBalanceSubtitle = summary
    ? summary.netMinutes > 0
      ? t.reports.summary.extraLabel
      : summary.netMinutes < 0
        ? t.reports.summary.owedLabel
        : t.reports.summary.balancedLabel
    : t.reports.summary.balancedLabel;

  function renderDayRow(day: MonthlyReportDayDto) {
    const { shortDate, weekday } = formatWorkDateParts(day.workDate, locale);
    const balance = formatDayBalance(day);
    const hasNotes = Boolean(day.notes?.trim());
    const hasDetails = hasNotes || day.timeOffs.length > 0;
    const isExpanded = Boolean(expandedDates[day.workDate]);
    const timeOffText =
      day.timeOffMinutes > 0 ? formatDuration(day.timeOffMinutes) : ZERO_DURATION_DISPLAY;
    const timeOffToneClass =
      day.timeOffMinutes > 0 ? BALANCE_TONE_CLASSES.neutral : BALANCE_TONE_CLASSES.muted;

    const toggleAriaLabel = isExpanded
      ? interpolate(t.reports.row.hideDetailsAria, { date: shortDate })
      : interpolate(t.reports.row.showDetailsAria, { date: shortDate });

    return (
      <Fragment key={day.workDate}>
        <tr className="border-b border-slate-100 transition-colors hover:bg-slate-50/80 dark:border-slate-800/80 dark:hover:bg-obsidian-800/50">
          <td className="whitespace-nowrap px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-medium tabular-nums text-slate-900 dark:text-slate-100">
                {shortDate}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">{weekday}</span>

              {!day.completed && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                  {t.reports.row.incompleteBadge}
                </span>
              )}

              {!day.isWorkingDay && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {t.reports.row.nonWorkingBadge}
                </span>
              )}

              {hasDetails && (
                <button
                  type="button"
                  onClick={() => toggleRowDetails(day.workDate)}
                  aria-expanded={isExpanded}
                  aria-label={toggleAriaLabel}
                  className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[11px] font-medium text-sky-700 transition-colors hover:bg-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300 dark:hover:bg-sky-500/20"
                >
                  <span>{t.reports.row.detailsLabel}</span>
                  {isExpanded ? (
                    <ChevronUp className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3 w-3" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>
          </td>
          <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300">
            {formatDisplayTime(isoToLocalHHMM(day.startTime), timeFormat)}
          </td>
          <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300">
            {formatDisplayTime(isoToLocalHHMM(day.lunchTime), timeFormat)}
          </td>
          <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300">
            {formatDisplayTime(isoToLocalHHMM(day.returnTime), timeFormat)}
          </td>
          <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300">
            {formatDisplayTime(isoToLocalHHMM(day.endTime), timeFormat)}
          </td>
          <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300">
            {formatOptionalDuration(day.morningMinutes)}
          </td>
          <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300">
            {formatOptionalDuration(day.lunchMinutes)}
          </td>
          <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300">
            {formatOptionalDuration(day.afternoonMinutes)}
          </td>
          <td className={`whitespace-nowrap px-3 py-2.5 text-right tabular-nums ${timeOffToneClass}`}>
            {timeOffText}
          </td>
          <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatOptionalDuration(day.workedMinutes)}
          </td>
          <td
            className={`whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums ${BALANCE_TONE_CLASSES[balance.tone]}`}
          >
            {balance.text}
          </td>
        </tr>

        {hasDetails && isExpanded && (
          <tr className="border-b border-slate-100 bg-slate-50/70 dark:border-slate-800/80 dark:bg-obsidian-950/60">
            <td colSpan={11} className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
              <div className="space-y-2">
                {hasNotes && (
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {t.reports.row.notesLabel}:{' '}
                    </span>
                    <span>{day.notes?.trim()}</span>
                  </div>
                )}

                {day.timeOffs.length > 0 && (
                  <div>
                    <p className="font-semibold text-slate-800 dark:text-slate-100">
                      {t.reports.row.timeOffsLabel}:
                    </p>
                    <ul className="mt-1 list-disc space-y-1 pl-5">
                      {day.timeOffs.map(entry => {
                        const startText = formatDisplayTime(
                          isoToLocalHHMM(entry.startTime),
                          timeFormat,
                        );
                        const endText = formatDisplayTime(isoToLocalHHMM(entry.endTime), timeFormat);
                        const durationText = getTimeOffDurationLabel(entry.startTime, entry.endTime);
                        const reasonText = entry.reason?.trim() || t.reports.row.noReasonLabel;

                        return (
                          <li key={entry.id}>
                            <span className="font-medium tabular-nums text-slate-800 dark:text-slate-100">
                              {startText} – {endText} ({durationText})
                            </span>
                            {' — '}
                            <span>{reasonText}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            </td>
          </tr>
        )}
      </Fragment>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t.reports.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.reports.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 lg:shrink-0 lg:flex-nowrap">
          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="md"
              className="h-10"
              onClick={handlePreviousMonth}
              disabled={loading}
              aria-label={t.reports.previousMonthAria}
            >
              <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Button>

            <input
              type="month"
              autoComplete="off"
              aria-label={t.reports.monthLabel}
              value={selectedMonth}
              onChange={handleMonthInputChange}
              disabled={loading}
              className="h-10 w-44 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 shadow-xs transition-colors focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 dark:border-slate-700 dark:bg-obsidian-800 dark:text-slate-100 dark:focus:border-sky-400 dark:disabled:bg-obsidian-900 dark:disabled:text-slate-600"
            />

            <Button
              variant="secondary"
              size="md"
              className="h-10"
              onClick={handleNextMonth}
              disabled={loading}
              aria-label={t.reports.nextMonthAria}
            >
              <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Button>
          </div>

          <Button
            variant="primary"
            size="md"
            className="h-10"
            loading={generating}
            disabled={loading || !report || !hasDays}
            onClick={handleGenerateHtmlReport}
          >
            <FileDown className="h-4 w-4" aria-hidden="true" />
            <span>{t.reports.generateHtmlButton}</span>
          </Button>
        </div>
      </div>

      {summary && (
        <Card>
          <CardContent className="grid grid-cols-1 gap-3 py-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3.5 py-3 dark:border-slate-800/80 dark:bg-obsidian-950/60">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t.reports.summary.completedDays}
              </p>
              <p className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {completedDaysLabel}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {recordedDaysSubtitle}
              </p>
            </div>

            <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3.5 py-3 dark:border-slate-800/80 dark:bg-obsidian-950/60">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t.reports.summary.totalWorked}
              </p>
              <p className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {formatDuration(summary.totalWorkedMinutes)}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {t.reports.summary.dailyAverage}: {formatOptionalDuration(dailyAverageMinutes)}
              </p>
            </div>

            <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3.5 py-3 dark:border-slate-800/80 dark:bg-obsidian-950/60">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t.reports.summary.expectedHours}
              </p>
              <p className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {formatDuration(summary.totalExpectedMinutes)}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {t.reports.table.timeOff}: {formatDuration(summary.totalTimeOffMinutes)}
              </p>
            </div>

            <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3.5 py-3 dark:border-slate-800/80 dark:bg-obsidian-950/60">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t.reports.summary.netBalance}
              </p>
              <p
                className={`mt-1 text-xl font-bold tabular-nums ${BALANCE_TONE_CLASSES[netBalanceTone]}`}
              >
                {formatSignedBalance(summary.netMinutes)}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {netBalanceSubtitle}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {!loading && report && !hasDays && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <CalendarX2 className="h-10 w-10 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-100">
              {t.reports.empty.title}
            </h2>
            <p className="mt-1.5 max-w-md text-sm text-slate-600 dark:text-slate-400">
              {interpolate(t.reports.empty.description, { month: monthTitle })}
            </p>
            <Link
              to="/tracking"
              className="mt-5 inline-flex items-center justify-center rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 dark:bg-sky-500 dark:font-semibold dark:text-slate-950 dark:hover:bg-sky-400 dark:focus-visible:ring-offset-obsidian-950"
            >
              {t.reports.empty.actionButton}
            </Link>
          </CardContent>
        </Card>
      )}

      {report && hasDays && summary && (
        <Card>
          <CardHeader>
            <CardTitle>
              {t.reports.table.title} — {monthTitle}
            </CardTitle>
            <CardDescription>{t.reports.table.description}</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/90 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-obsidian-950/80 dark:text-slate-400">
                    <th className="whitespace-nowrap px-3 py-3">{t.reports.table.date}</th>
                    <th className="whitespace-nowrap px-3 py-3 text-right">{t.reports.table.start}</th>
                    <th className="whitespace-nowrap px-3 py-3 text-right">{t.reports.table.lunch}</th>
                    <th className="whitespace-nowrap px-3 py-3 text-right">{t.reports.table.return}</th>
                    <th className="whitespace-nowrap px-3 py-3 text-right">{t.reports.table.end}</th>
                    <th className="whitespace-nowrap px-3 py-3 text-right">
                      {t.reports.table.morning}
                    </th>
                    <th className="whitespace-nowrap px-3 py-3 text-right">
                      {t.reports.table.lunchBreak}
                    </th>
                    <th className="whitespace-nowrap px-3 py-3 text-right">
                      {t.reports.table.afternoon}
                    </th>
                    <th className="whitespace-nowrap px-3 py-3 text-right">
                      {t.reports.table.timeOff}
                    </th>
                    <th className="whitespace-nowrap px-3 py-3 text-right">
                      {t.reports.table.worked}
                    </th>
                    <th className="whitespace-nowrap px-3 py-3 text-right">
                      {t.reports.table.balance}
                    </th>
                  </tr>
                </thead>
                <tbody>{days.map(renderDayRow)}</tbody>
                <tfoot>
                  <tr className="border-t border-slate-200 bg-slate-50/90 font-semibold text-slate-900 dark:border-slate-800 dark:bg-obsidian-950/80 dark:text-slate-100">
                    <td colSpan={5} className="whitespace-nowrap px-3 py-3">
                      {t.reports.table.totals}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                      {formatDuration(summary.totalMorningMinutes)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                      {formatDuration(summary.totalLunchMinutes)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                      {formatDuration(summary.totalAfternoonMinutes)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                      {formatDuration(summary.totalTimeOffMinutes)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                      {formatDuration(summary.totalWorkedMinutes)}
                    </td>
                    <td
                      className={`whitespace-nowrap px-3 py-3 text-right tabular-nums ${BALANCE_TONE_CLASSES[netBalanceTone]}`}
                    >
                      {formatSignedBalance(summary.netMinutes)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
