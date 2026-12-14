import { AlertTriangle, Coffee, Pencil, Play, Square, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Button, Modal, TimeInput } from '@/components/ui';
import { useI18n } from '@/hooks/useI18n';
import type { TimeFormat } from '@/hooks/usePreferences';
import { interpolate } from '@/locales';
import type { SnackBreakMode } from '@/types/work';
import {
  formatCountdownMMSS,
  formatDisplayTime,
  formatDuration,
  getSnackBreakStartBlockReason,
  toMinutes,
  type LocalSnackBreakEntry,
  type WorkDayEvents,
} from '@/utils/timeTracking';

export interface SnackBreakModalProps {
  open: boolean;
  onClose: () => void;
  snackBreakMode: SnackBreakMode;
  snackBreakMinutes: number;
  events: WorkDayEvents;
  snackBreaks: LocalSnackBreakEntry[];
  activeSnack: LocalSnackBreakEntry | null;
  remainingSeconds: number | null;
  locked: boolean;
  submitting: boolean;
  timeFormat: TimeFormat;
  errorMessage: string;
  onStartSnack: () => Promise<void> | void;
  onStopSnack: (id: string) => Promise<void> | void;
  onUpdateSnack: (id: string, startHHMM: string, endHHMM: string) => Promise<boolean>;
  onDeleteSnack: (id: string) => Promise<void> | void;
  onClearError?: () => void;
}

const SECONDS_PER_MINUTE = 60;

export function SnackBreakModal({
  open,
  onClose,
  snackBreakMode,
  snackBreakMinutes,
  events,
  snackBreaks,
  activeSnack,
  remainingSeconds,
  locked,
  submitting,
  timeFormat,
  errorMessage,
  onStartSnack,
  onStopSnack,
  onUpdateSnack,
  onDeleteSnack,
  onClearError,
}: SnackBreakModalProps) {
  const { t } = useI18n();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editStart, setEditStart] = useState('');
  const [editEnd, setEditEnd] = useState('');
  const [editError, setEditError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (open) return;

    setEditingId(null);
    setEditStart('');
    setEditEnd('');
    setEditError('');
    setConfirmDeleteId(null);
  }, [open]);

  const completedEntries = snackBreaks.filter(entry => entry.end !== null);
  const blockReason = getSnackBreakStartBlockReason(
    events,
    snackBreaks,
    snackBreakMode,
    snackBreakMinutes,
    locked,
  );

  const resolvedRemaining = remainingSeconds ?? snackBreakMinutes * SECONDS_PER_MINUTE;
  const exceeded = activeSnack !== null && resolvedRemaining < 0;
  const countdownText = formatCountdownMMSS(resolvedRemaining);

  const timerPanelClass = exceeded
    ? 'border-rose-300 bg-rose-50/80 dark:border-rose-500/45 dark:bg-rose-500/10'
    : 'border-sky-200 bg-sky-50/70 dark:border-sky-500/40 dark:bg-sky-500/10';
  const countdownClass = exceeded
    ? 'text-rose-600 dark:text-rose-400'
    : 'text-sky-600 dark:text-sky-300';

  function beginEdit(entry: LocalSnackBreakEntry): void {
    if (locked || submitting) return;

    setConfirmDeleteId(null);
    setEditingId(entry.id);
    setEditStart(entry.start);
    setEditEnd(entry.end ?? '');
    setEditError('');
    onClearError?.();
  }

  function cancelEdit(): void {
    setEditingId(null);
    setEditStart('');
    setEditEnd('');
    setEditError('');
    onClearError?.();
  }

  async function handleSaveEdit(event: FormEvent): Promise<void> {
    event.preventDefault();

    if (!editingId || locked || submitting) return;

    if (!editStart.trim()) {
      setEditError(t.dashboard.snackBreak.validation.startRequired);
      return;
    }

    if (!editEnd.trim()) {
      setEditError(t.dashboard.snackBreak.validation.endRequired);
      return;
    }

    const startMin = toMinutes(editStart);
    const endMin = toMinutes(editEnd);

    if (startMin === -1 || endMin === -1) {
      setEditError(t.dashboard.snackBreak.validation.invalidFormat);
      return;
    }

    if (startMin >= endMin) {
      setEditError(t.dashboard.snackBreak.validation.startBeforeEnd);
      return;
    }

    const saved = await onUpdateSnack(editingId, editStart, editEnd);

    if (saved) cancelEdit();
  }

  async function handleConfirmDelete(id: string): Promise<void> {
    if (locked || submitting) return;

    await onDeleteSnack(id);
    setConfirmDeleteId(null);
  }

  const footerContent = (
    <Button variant="secondary" onClick={onClose} disabled={submitting}>
      {activeSnack ? t.dashboard.snackBreak.minimizeButton : t.common.close}
    </Button>
  );

  const displayedFormError = editError || errorMessage;

  return (
    <Modal
      open={open}
      title={t.dashboard.snackBreak.modalTitle}
      onClose={submitting ? () => undefined : onClose}
      closeOnBackdrop={!submitting}
      showCloseButton
      footer={footerContent}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-5">
        {activeSnack ? (
          <div className={`space-y-4 rounded-xl border p-4 ${timerPanelClass}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-0.5 font-semibold text-slate-800 dark:bg-obsidian-900/80 dark:text-slate-100">
                <Coffee className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                {t.dashboard.snackBreak.periods[activeSnack.period]}
              </span>
              <span>
                {interpolate(t.dashboard.snackBreak.startedAt, {
                  time: formatDisplayTime(activeSnack.start, timeFormat),
                })}
              </span>
            </div>

            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {exceeded
                  ? t.dashboard.snackBreak.exceededLabel
                  : t.dashboard.snackBreak.remainingLabel}
              </p>
              <p
                data-testid="snack-countdown"
                className={`mt-1 text-5xl font-extrabold tabular-nums tracking-tight ${countdownClass}`}
              >
                {countdownText}
              </p>
            </div>

            {exceeded && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-white/80 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/40 dark:bg-obsidian-900/70 dark:text-rose-300"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.dashboard.snackBreak.exceededWarning}</span>
              </div>
            )}

            <div className="flex flex-col items-center gap-2">
              <Button
                variant="danger"
                loading={submitting}
                disabled={locked || submitting}
                onClick={() => void onStopSnack(activeSnack.id)}
                className="w-full sm:w-auto sm:min-w-[160px]"
              >
                <Square className="h-4 w-4" aria-hidden="true" />
                <span>{t.dashboard.snackBreak.stopButton}</span>
              </Button>
              <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                {t.dashboard.snackBreak.backgroundHint}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-6 text-center dark:border-slate-800 dark:bg-obsidian-950/60">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t.dashboard.snackBreak.remainingLabel}
              </p>
              <p
                data-testid="snack-countdown"
                className="mt-1 text-5xl font-extrabold tabular-nums tracking-tight text-sky-600 dark:text-sky-300"
              >
                {countdownText}
              </p>
            </div>

            <div className="flex flex-col items-center gap-2.5">
              <Button
                variant="primary"
                loading={submitting}
                disabled={blockReason !== null || submitting}
                onClick={() => void onStartSnack()}
                className="w-full sm:w-auto sm:min-w-[160px]"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>{t.dashboard.snackBreak.startButton}</span>
              </Button>

              {blockReason !== null && (
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  {t.dashboard.snackBreak.disabledReasons[blockReason]}
                </p>
              )}
            </div>
          </div>
        )}

        {errorMessage && !editingId && (
          <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {errorMessage}
          </p>
        )}

        {completedEntries.length > 0 && (
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t.dashboard.snackBreak.recordedTitle}
            </h3>

            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-obsidian-950/60">
              {completedEntries.map(entry => {
                const periodLabel = t.dashboard.snackBreak.periods[entry.period];
                const durationMin =
                  entry.end !== null
                    ? Math.max(0, toMinutes(entry.end) - toMinutes(entry.start))
                    : 0;

                if (editingId === entry.id)
                  return (
                    <li key={entry.id} className="p-3.5">
                      <form onSubmit={e => void handleSaveEdit(e)} autoComplete="off" className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {periodLabel}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <TimeInput
                            label={t.dashboard.snackBreak.startTimeLabel}
                            required
                            disabled={locked || submitting}
                            timeFormat={timeFormat}
                            value={editStart}
                            onChange={next => {
                              setEditStart(next);
                              setEditError('');
                              onClearError?.();
                            }}
                          />
                          <TimeInput
                            label={t.dashboard.snackBreak.endTimeLabel}
                            required
                            disabled={locked || submitting}
                            timeFormat={timeFormat}
                            value={editEnd}
                            onChange={next => {
                              setEditEnd(next);
                              setEditError('');
                              onClearError?.();
                            }}
                          />
                        </div>

                        {displayedFormError && (
                          <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                            {displayedFormError}
                          </p>
                        )}

                        <div className="flex items-center justify-end gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={submitting}
                            onClick={cancelEdit}
                          >
                            {t.dashboard.snackBreak.cancelButton}
                          </Button>
                          <Button
                            type="submit"
                            variant="primary"
                            size="sm"
                            loading={submitting}
                            disabled={locked}
                          >
                            {t.dashboard.snackBreak.saveButton}
                          </Button>
                        </div>
                      </form>
                    </li>
                  );

                if (confirmDeleteId === entry.id)
                  return (
                    <li
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-2 bg-rose-50/70 px-3.5 py-2.5 text-sm dark:bg-rose-500/10"
                    >
                      <span className="text-xs font-medium text-rose-700 dark:text-rose-300">
                        {t.dashboard.snackBreak.confirmDeletePrompt}
                      </span>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={submitting}
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          {t.dashboard.snackBreak.cancelButton}
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          loading={submitting}
                          disabled={locked}
                          onClick={() => void handleConfirmDelete(entry.id)}
                        >
                          {t.dashboard.snackBreak.confirmDeleteButton}
                        </Button>
                      </div>
                    </li>
                  );

                return (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-obsidian-800 dark:text-slate-200">
                        {periodLabel}
                      </span>
                      <span className="font-medium tabular-nums text-slate-900 dark:text-slate-100">
                        {formatDisplayTime(entry.start, timeFormat)} –{' '}
                        {formatDisplayTime(entry.end, timeFormat)}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {formatDuration(durationMin)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={locked || submitting}
                        onClick={() => beginEdit(entry)}
                        aria-label={interpolate(t.dashboard.snackBreak.editAriaLabel, {
                          period: periodLabel,
                        })}
                        title={t.dashboard.snackBreak.editButton}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={locked || submitting}
                        onClick={() => {
                          cancelEdit();
                          setConfirmDeleteId(entry.id);
                        }}
                        aria-label={interpolate(t.dashboard.snackBreak.deleteAriaLabel, {
                          period: periodLabel,
                        })}
                        title={t.dashboard.snackBreak.deleteButton}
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
          </div>
        )}
      </div>
    </Modal>
  );
}
