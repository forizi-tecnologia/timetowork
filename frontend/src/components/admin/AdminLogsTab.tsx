import { ChevronDown, ChevronUp, Copy, FileDown } from 'lucide-react';
import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
} from '@/components/ui';
import { useI18n } from '@/hooks/useI18n';
import { useLoading } from '@/hooks/useLoading';
import { useNotification } from '@/hooks/useNotification';
import { usePreferences, type TimeFormat } from '@/hooks/usePreferences';
import { interpolate } from '@/locales';
import { adminService } from '@/services/adminService';
import type { AdminErrorLogDto, ErrorLogFilterParams } from '@/types/admin';
import type { SupportedLocale } from '@/types/auth';
import {
  downloadTextFile,
  formatErrorLogAsJson,
  formatErrorLogAsMarkdown,
} from '@/utils/errorLogExport';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SERVER_ERROR_MIN_STATUS = 500;
const SHORT_ID_LENGTH = 8;

function formatLogTimestamp(
  isoTimestamp: string,
  locale: SupportedLocale,
  timeFormat: TimeFormat,
): string {
  const date = new Date(isoTimestamp);

  if (Number.isNaN(date.getTime())) return isoTimestamp;

  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: timeFormat === '12h',
  }).format(date);
}

function getShortLogId(id: string): string {
  const sanitized = id.replace(/[^a-zA-Z0-9_-]/g, '');
  return sanitized.slice(0, SHORT_ID_LENGTH) || 'entry';
}

function buildDateFilterParams(dateValue: string): ErrorLogFilterParams | undefined {
  if (!DATE_PATTERN.test(dateValue)) return undefined;

  const [year, month, day] = dateValue.split('-').map(Number);
  const from = new Date(year, month - 1, day, 0, 0, 0, 0).toISOString();
  const to = new Date(year, month - 1, day, 23, 59, 59, 999).toISOString();

  return { date: dateValue, from, to };
}

function getStatusBadgeClass(statusCode: number): string {
  if (statusCode >= SERVER_ERROR_MIN_STATUS)
    return 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30';

  return 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30';
}

function hasLogDetails(log: AdminErrorLogDto): boolean {
  const hasContext = log.requestContext !== null && Object.keys(log.requestContext).length > 0;
  return Boolean(log.stackTrace) || hasContext;
}

export function AdminLogsTab() {
  const { locale, t, translateApiError } = useI18n();
  const { timeFormat } = usePreferences();
  const { showLoading, hideLoading } = useLoading();
  const notification = useNotification();
  const i18nRef = useRef({ t, translateApiError });
  const mountedRef = useRef(true);

  useEffect(() => {
    i18nRef.current = { t, translateApiError };
  }, [t, translateApiError]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const [logs, setLogs] = useState<AdminErrorLogDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterDate, setFilterDate] = useState('');
  const [expandedLogs, setExpandedLogs] = useState<Record<string, boolean>>({});

  const fetchLogs = useCallback(
    async (params?: ErrorLogFilterParams): Promise<void> => {
      const { t: dict, translateApiError: translateError } = i18nRef.current;
      setLoading(true);
      setExpandedLogs({});
      showLoading(dict.admin.logs.loadingMessage);

      try {
        const result = await adminService.getErrorLogs(params);

        if (!mountedRef.current) return;

        setLogs(result);
      } catch (error) {
        if (!mountedRef.current) return;

        setLogs([]);
        notification.error(
          dict.admin.logs.loadErrorTitle,
          translateError(error, dict.errors.INTERNAL_SERVER_ERROR),
        );
      } finally {
        hideLoading();

        if (mountedRef.current) setLoading(false);
      }
    },
    [showLoading, hideLoading, notification],
  );

  useEffect(() => {
    void fetchLogs();
  }, [fetchLogs]);

  async function handleFilterSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    if (loading) return;

    await fetchLogs(buildDateFilterParams(filterDate));
  }

  async function handleClearFilter(): Promise<void> {
    if (loading) return;

    setFilterDate('');
    await fetchLogs();
  }

  function toggleDetails(logId: string): void {
    setExpandedLogs(prev => ({
      ...prev,
      [logId]: !prev[logId],
    }));
  }

  async function handleCopyLog(log: AdminErrorLogDto): Promise<void> {
    const markdown = formatErrorLogAsMarkdown(log, t.admin.logs.export);

    try {
      if (!navigator.clipboard?.writeText)
        throw new Error('Clipboard unavailable');

      await navigator.clipboard.writeText(markdown);
      notification.success(t.admin.logs.copiedMessage);
    } catch {
      notification.error(t.admin.logs.copyErrorTitle, t.admin.logs.copyErrorDescription);
    }
  }

  function handleDownloadMarkdown(log: AdminErrorLogDto): void {
    const markdown = formatErrorLogAsMarkdown(log, t.admin.logs.export);
    downloadTextFile(
      `error-log-${getShortLogId(log.id)}.md`,
      markdown,
      'text/markdown;charset=utf-8',
    );
    notification.success(t.admin.logs.exportedMdMessage);
  }

  function handleDownloadJson(log: AdminErrorLogDto): void {
    const json = formatErrorLogAsJson(log);
    downloadTextFile(
      `error-log-${getShortLogId(log.id)}.json`,
      json,
      'application/json;charset=utf-8',
    );
    notification.success(t.admin.logs.exportedJsonMessage);
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <CardTitle>{t.admin.logs.title}</CardTitle>
          <CardDescription>{t.admin.logs.description}</CardDescription>
        </div>

        <form onSubmit={handleFilterSubmit} className="flex flex-wrap items-end gap-2">
          <div className="w-44">
            <Input
              name="errorLogDate"
              type="date"
              label={t.admin.logs.dateLabel}
              value={filterDate}
              onChange={e => setFilterDate(e.target.value)}
              disabled={loading}
              className="h-10"
            />
          </div>
          <Button type="submit" variant="primary" disabled={loading} className="h-10">
            {t.admin.logs.filterButton}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={loading}
            onClick={() => void handleClearFilter()}
            className="h-10"
          >
            {t.admin.logs.clearButton}
          </Button>
        </form>
      </CardHeader>

      <CardContent>
        {!loading && logs.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
            {t.admin.logs.emptyMessage}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="pb-3 pr-4">{t.admin.logs.columns.date}</th>
                  <th className="pb-3 pr-4">{t.admin.logs.columns.login}</th>
                  <th className="pb-3 pr-4">{t.admin.logs.columns.error}</th>
                  <th className="pb-3 text-right">{t.admin.logs.columns.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {logs.map(log => {
                  const expanded = Boolean(expandedLogs[log.id]);
                  const showDetailsToggle = hasLogDetails(log);
                  const detailsLabel = expanded
                    ? t.admin.logs.hideDetails
                    : t.admin.logs.showDetails;
                  const DetailsIcon = expanded ? ChevronUp : ChevronDown;

                  return (
                    <Fragment key={log.id}>
                      <tr className="align-top">
                        <td className="py-3 pr-4 whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">
                          {formatLogTimestamp(log.createdAt, locale, timeFormat)}
                        </td>
                        <td className="py-3 pr-4 text-slate-700 dark:text-slate-300">
                          {log.userEmail ?? (
                            <span className="text-slate-400 dark:text-slate-500">
                              {t.admin.logs.anonymousLabel}
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ${getStatusBadgeClass(log.statusCode)}`}
                            >
                              {log.statusCode}
                            </span>
                            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700 dark:bg-obsidian-800 dark:text-slate-300">
                              {log.method} {log.path}
                            </code>
                            {log.errorCode && (
                              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                {log.errorCode}
                              </span>
                            )}
                          </div>
                          <p className="mt-1.5 text-sm text-slate-900 dark:text-slate-100">
                            {log.message}
                          </p>
                          {showDetailsToggle && (
                            <button
                              type="button"
                              aria-expanded={expanded}
                              onClick={() => toggleDetails(log.id)}
                              className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-sky-600 transition-colors hover:text-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-sky-400 dark:hover:text-sky-300"
                            >
                              <DetailsIcon className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{detailsLabel}</span>
                            </button>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <Button
                              variant="secondary"
                              size="sm"
                              aria-label={interpolate(t.admin.logs.copyAriaLabel, { id: log.id })}
                              onClick={() => void handleCopyLog(log)}
                            >
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{t.admin.logs.copyButton}</span>
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              aria-label={interpolate(t.admin.logs.downloadMdAriaLabel, {
                                id: log.id,
                              })}
                              onClick={() => handleDownloadMarkdown(log)}
                            >
                              <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{t.admin.logs.downloadMdButton}</span>
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              aria-label={interpolate(t.admin.logs.downloadJsonAriaLabel, {
                                id: log.id,
                              })}
                              onClick={() => handleDownloadJson(log)}
                            >
                              <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{t.admin.logs.downloadJsonButton}</span>
                            </Button>
                          </div>
                        </td>
                      </tr>

                      {expanded && showDetailsToggle && (
                        <tr className="bg-slate-50/70 dark:bg-obsidian-800/40">
                          <td colSpan={4} className="px-4 py-3">
                            <div className="space-y-3">
                              {log.requestContext !== null &&
                                Object.keys(log.requestContext).length > 0 && (
                                  <div>
                                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                      {t.admin.logs.requestContextLabel}
                                    </p>
                                    <pre className="mt-1 overflow-x-auto rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-800 dark:border-slate-700 dark:bg-obsidian-950 dark:text-slate-200">
                                      {JSON.stringify(log.requestContext, null, 2)}
                                    </pre>
                                  </div>
                                )}

                              {log.stackTrace && (
                                <div>
                                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                    {t.admin.logs.stackTraceLabel}
                                  </p>
                                  <pre className="mt-1 overflow-x-auto rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-800 dark:border-slate-700 dark:bg-obsidian-950 dark:text-slate-200">
                                    {log.stackTrace}
                                  </pre>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
