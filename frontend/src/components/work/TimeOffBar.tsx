import {
  ChevronDown,
  ChevronUp,
  Coffee,
  PauseCircle,
  Pencil,
  Play,
  Plus,
  Square,
  Trash2,
} from 'lucide-react';
import { type FormEvent } from 'react';
import { Button, Card, Input, TimeInput } from '@/components/ui';
import { useI18n } from '@/hooks/useI18n';
import type { TimeFormat } from '@/hooks/usePreferences';
import { interpolate } from '@/locales';
import {
  TIME_OFF_REASON_MAX_LENGTH,
  formatDisplayTime,
  formatDuration,
  toMinutes,
  type LocalTimeOffEntry,
} from '@/utils/timeTracking';

export interface TimeOffBarProps {
  entries: LocalTimeOffEntry[];
  summary: string;
  activeTimer: boolean;
  expanded: boolean;
  locked: boolean;
  submitting: boolean;
  timeFormat: TimeFormat;
  startInput: string;
  endInput: string;
  reasonInput: string;
  draftDurationMinutes: number | null;
  errorMessage: string;
  onToggleTimer: () => void;
  onToggleExpand: () => void;
  onStartInputChange: (value: string) => void;
  onEndInputChange: (value: string) => void;
  onReasonInputChange: (value: string) => void;
  onSubmitManual: (event: FormEvent) => void;
  onEditEntry: (entry: LocalTimeOffEntry) => void;
  onRemoveEntry: (id: string) => void;
  snackActive?: boolean;
  snackCountdown?: string | null;
  snackExceeded?: boolean;
  onOpenSnackModal?: () => void;
}

const EMPTY_DURATION_LABEL = '--';

export function TimeOffBar({
  entries,
  summary,
  activeTimer,
  expanded,
  locked,
  submitting,
  timeFormat,
  startInput,
  endInput,
  reasonInput,
  draftDurationMinutes,
  errorMessage,
  onToggleTimer,
  onToggleExpand,
  onStartInputChange,
  onEndInputChange,
  onReasonInputChange,
  onSubmitManual,
  onEditEntry,
  onRemoveEntry,
  snackActive = false,
  snackCountdown = null,
  snackExceeded = false,
  onOpenSnackModal,
}: TimeOffBarProps) {
  const { t } = useI18n();
  const timerVariant = activeTimer ? 'danger' : 'primary';
  const timerLabel = activeTimer ? t.dashboard.timeOff.stopButton : t.dashboard.timeOff.startButton;
  const TimerIcon = activeTimer ? Square : Play;
  const ExpandChevron = expanded ? ChevronUp : ChevronDown;
  const durationLabel =
    draftDurationMinutes !== null ? formatDuration(draftDurationMinutes) : EMPTY_DURATION_LABEL;
  const actionDisabled = submitting || locked;
  const hasEntries = entries.length > 0;

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-obsidian-800 dark:text-sky-400">
            <PauseCircle className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.dashboard.timeOff.title}
            </span>
            <span className="text-sm text-slate-500 dark:text-slate-400">{summary}</span>
          </div>
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto sm:flex-wrap">
          {onOpenSnackModal && (
            <Button
              variant={snackActive && snackExceeded ? 'danger' : 'secondary'}
              size="sm"
              onClick={onOpenSnackModal}
              className={`h-9 flex-auto gap-1.5 px-2.5 text-xs sm:h-auto sm:flex-none sm:gap-2 sm:px-3 sm:text-sm ${
                snackActive && !snackExceeded
                  ? 'border-sky-300 bg-sky-50 text-sky-700 hover:bg-sky-100 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500/25'
                  : ''
              }`}
            >
              <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
              {snackActive && snackCountdown ? (
                <span className="tabular-nums">
                  {t.dashboard.snackBreak.activePillPrefix} · {snackCountdown}
                </span>
              ) : (
                <span>{t.dashboard.snackBreak.triggerButton}</span>
              )}
            </Button>
          )}

          <Button
            variant={timerVariant}
            size="sm"
            disabled={actionDisabled}
            onClick={onToggleTimer}
            className="h-9 flex-auto gap-1.5 px-2.5 text-xs sm:h-auto sm:flex-none sm:gap-2 sm:px-3 sm:text-sm"
          >
            <TimerIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{timerLabel}</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={onToggleExpand}
            aria-expanded={expanded}
            className="h-9 flex-auto gap-1.5 px-2.5 text-xs sm:h-auto sm:flex-none sm:gap-2 sm:px-3 sm:text-sm"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.dashboard.timeOff.manualButton}</span>
            <ExpandChevron className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="space-y-4 border-t border-slate-100 px-5 py-4 dark:border-slate-800/80">
          <form onSubmit={onSubmitManual} autoComplete="off" className="space-y-3">
            <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-3">
              <TimeInput
                label={t.dashboard.timeOff.startTimeLabel}
                required
                disabled={locked}
                timeFormat={timeFormat}
                value={startInput}
                onChange={onStartInputChange}
              />
              <TimeInput
                label={t.dashboard.timeOff.endTimeLabel}
                required
                disabled={locked}
                timeFormat={timeFormat}
                value={endInput}
                onChange={onEndInputChange}
              />
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  {t.dashboard.timeOff.durationLabel}
                </span>
                <div
                  aria-label={t.dashboard.timeOff.durationAriaLabel}
                  className="flex h-[38px] min-w-[84px] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold tabular-nums text-slate-700 dark:border-slate-700/80 dark:bg-obsidian-950/70 dark:text-sky-400"
                >
                  {durationLabel}
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <Input
                label={t.dashboard.timeOff.reasonLabel}
                type="text"
                disabled={locked}
                maxLength={TIME_OFF_REASON_MAX_LENGTH}
                placeholder={t.dashboard.timeOff.reasonPlaceholder}
                value={reasonInput}
                onChange={e => onReasonInputChange(e.target.value)}
              />
              <Button
                type="submit"
                variant="primary"
                disabled={locked}
                loading={submitting}
                className="w-full sm:w-auto"
              >
                {t.dashboard.timeOff.saveButton}
              </Button>
            </div>
          </form>

          {errorMessage && (
            <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {errorMessage}
            </p>
          )}

          {hasEntries && (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100 bg-slate-50/60 dark:divide-slate-800 dark:border-slate-800 dark:bg-obsidian-950/60">
              {entries.map(entry => {
                const duration = toMinutes(entry.end) - toMinutes(entry.start);
                const formattedRange = `${formatDisplayTime(entry.start, timeFormat)} – ${formatDisplayTime(entry.end, timeFormat)}`;

                return (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span className="font-medium tabular-nums text-slate-900 dark:text-slate-100">
                        {formattedRange}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {formatDuration(duration)}
                      </span>
                      {entry.reason && (
                        <span className="text-slate-600 dark:text-slate-300">{entry.reason}</span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={actionDisabled}
                        onClick={() => onEditEntry(entry)}
                        aria-label={interpolate(t.dashboard.timeOff.editAriaLabel, {
                          start: entry.start,
                          end: entry.end,
                        })}
                        title={t.dashboard.timeOff.editTitle}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={actionDisabled}
                        onClick={() => onRemoveEntry(entry.id)}
                        aria-label={interpolate(t.dashboard.timeOff.removeAriaLabel, {
                          start: entry.start,
                          end: entry.end,
                        })}
                        title={t.dashboard.timeOff.removeTitle}
                      >
                        <Trash2
                          className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400"
                          aria-hidden="true"
                        />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}
