import { CalendarClock, CheckCircle2, Clock, Pencil, Play, Trash2, type LucideIcon } from 'lucide-react';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui';
import { useI18n } from '@/hooks/useI18n';
import type { TimeFormat } from '@/hooks/usePreferences';
import { interpolate } from '@/locales';
import {
  formatDisplayTime,
  getPreviousWorkEvent,
  type WorkDayEvents,
  type WorkEventKey,
} from '@/utils/timeTracking';

export interface TimelineStepMeta {
  key: WorkEventKey;
  icon: LucideIcon;
}

export interface WorkTimelineCardProps {
  steps: readonly TimelineStepMeta[];
  events: WorkDayEvents;
  scheduledTimes: Record<WorkEventKey, string | null>;
  nextStep: WorkEventKey | null;
  timeFormat: TimeFormat;
  disabled: boolean;
  locked?: boolean;
  submitting?: boolean;
  onRecordNow: (step: WorkEventKey) => void;
  onRecordScheduled: (step: WorkEventKey) => void;
  onEdit: (step: WorkEventKey) => void;
  onClear: (step: WorkEventKey) => void;
}

interface TimelineTooltipMessages {
  dateLocked: string;
  savingEntry: string;
  scheduledAlreadyRecorded: string;
  scheduledUnavailable: string;
  recordScheduledAria: string;
}

function resolveRecordNowTooltip(
  locked: boolean,
  submitting: boolean,
  outOfOrder: boolean,
  outOfOrderTooltip: string,
  recordNowLabel: string,
  messages: Pick<TimelineTooltipMessages, 'dateLocked' | 'savingEntry'>,
): string {
  if (locked) return messages.dateLocked;

  if (submitting) return messages.savingEntry;

  if (outOfOrder) return outOfOrderTooltip;

  return recordNowLabel;
}

function resolveScheduledStepTooltip(
  recorded: boolean,
  locked: boolean,
  submitting: boolean,
  outOfOrder: boolean,
  formattedScheduledTime: string | null,
  stepLabel: string,
  outOfOrderTooltip: string,
  messages: TimelineTooltipMessages,
): string {
  if (recorded) return interpolate(messages.scheduledAlreadyRecorded, { step: stepLabel });

  if (locked) return messages.dateLocked;

  if (submitting) return messages.savingEntry;

  if (outOfOrder) return outOfOrderTooltip;

  if (!formattedScheduledTime)
    return interpolate(messages.scheduledUnavailable, { step: stepLabel });

  return interpolate(messages.recordScheduledAria, {
    step: stepLabel,
    time: formattedScheduledTime,
  });
}

export function WorkTimelineCard({
  steps,
  events,
  scheduledTimes,
  nextStep,
  timeFormat,
  disabled,
  locked = false,
  submitting = false,
  onRecordNow,
  onRecordScheduled,
  onEdit,
  onClear,
}: WorkTimelineCardProps) {
  const { t } = useI18n();
  const recordedCount = steps.filter(step => events[step.key] !== null).length;
  const progressWidthPercent =
    steps.length > 1 ? Math.round((Math.min(recordedCount, steps.length - 1) / (steps.length - 1)) * 100) : 0;

  return (
    <Card className="flex flex-col justify-between">
      <CardHeader className="border-b-0 pb-3">
        <CardTitle className="text-sm font-semibold">{t.dashboard.timeline.title}</CardTitle>
        <CardDescription className="text-xs">{t.dashboard.timeline.subtitle}</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-center pt-1 pb-6">
        <div className="relative">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-4 right-[12%] left-[12%] hidden h-0.5 bg-slate-200 xl:block dark:bg-slate-800"
          >
            <div
              className="h-full bg-sky-500 transition-all duration-500 dark:bg-sky-400"
              style={{ width: `${progressWidthPercent}%` }}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {steps.map(step => {
              const Icon = step.icon;
              const recordedValue = events[step.key];
              const recorded = recordedValue !== null;
              const current = !recorded && nextStep === step.key;
              const outOfOrder = !recorded && !current;
              const requiredStep = nextStep ?? getPreviousWorkEvent(step.key);
              const label = t.dashboard.steps[step.key];
              const formattedTime = formatDisplayTime(recordedValue, timeFormat);
              const scheduledTime = scheduledTimes[step.key];
              const formattedScheduledTime = scheduledTime
                ? formatDisplayTime(scheduledTime, timeFormat)
                : null;
              const recordNowLabel = interpolate(t.dashboard.card.recordNowAria, { step: label });
              const outOfOrderTooltip = requiredStep
                ? interpolate(t.dashboard.card.stepOrderRequired, {
                    previous: t.dashboard.steps[requiredStep],
                    step: label,
                  })
                : interpolate(t.dashboard.card.workdayAlreadyEnded, { step: label });
              const recordNowTooltip = resolveRecordNowTooltip(
                locked,
                submitting,
                outOfOrder,
                outOfOrderTooltip,
                recordNowLabel,
                t.dashboard.card,
              );
              const scheduledTooltip = resolveScheduledStepTooltip(
                recorded,
                locked,
                submitting,
                outOfOrder,
                formattedScheduledTime,
                label,
                outOfOrderTooltip,
                t.dashboard.card,
              );
              const scheduledDisabled =
                disabled || locked || submitting || recorded || outOfOrder || !formattedScheduledTime;
              const actionDisabled = disabled || locked || submitting;
              const editManuallyLabel = interpolate(t.dashboard.card.editManuallyAria, {
                step: label,
              });
              const clearLabel = interpolate(t.dashboard.card.clearAria, { step: label });

              const nodeBadgeClass = recorded
                ? 'border-sky-500 bg-sky-500 text-white shadow-xs dark:border-sky-400 dark:bg-sky-400 dark:text-obsidian-950 dark:shadow-[0_0_12px_rgba(56,189,248,0.5)]'
                : current
                  ? 'border-sky-500 bg-white text-sky-600 ring-4 ring-sky-500/20 dark:border-sky-400 dark:bg-obsidian-900 dark:text-sky-300 dark:ring-sky-400/20'
                  : 'border-slate-300 bg-white text-slate-400 dark:border-slate-700 dark:bg-obsidian-900 dark:text-slate-500';

              const stepCardClass = current
                ? 'border-sky-400 bg-sky-50/40 shadow-sm dark:border-sky-500/70 dark:bg-sky-500/10 dark:shadow-[0_0_24px_-8px_rgba(14,165,233,0.45)]'
                : recorded
                  ? 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-obsidian-950/60'
                  : 'border-slate-200/80 bg-white dark:border-slate-800/70 dark:bg-obsidian-950/35';

              return (
                <div key={step.key} className="flex flex-col items-center gap-3">
                  <div
                    aria-hidden="true"
                    className={`relative z-10 hidden h-8 w-8 items-center justify-center rounded-full border-2 transition-all sm:flex ${nodeBadgeClass}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </div>

                  <div
                    className={`flex w-full flex-col justify-between rounded-xl border px-3 pt-3.5 pb-2.5 ${stepCardClass}`}
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <Icon
                        className="h-3.5 w-3.5 shrink-0 text-sky-600 sm:hidden dark:text-sky-400"
                        aria-hidden="true"
                      />
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {label}
                      </span>
                    </div>

                    <p className="mt-2 text-center text-xl font-bold tabular-nums tracking-tight text-slate-900 dark:text-slate-100">
                      {formattedTime}
                    </p>

                    <div className="mt-2 flex items-center justify-center gap-1 text-[11px] font-medium">
                      {recorded ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>{t.dashboard.timeline.statusRecorded}</span>
                        </span>
                      ) : current ? (
                        <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-300">
                          <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>{interpolate(t.dashboard.timeline.statusNext, { step: label })}</span>
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">
                          {t.dashboard.timeline.statusPending}
                        </span>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-center gap-1 border-t border-slate-200/70 pt-2 dark:border-slate-800/80">
                      {!recorded && (
                        <span className="inline-flex" title={recordNowTooltip}>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={actionDisabled || outOfOrder}
                            onClick={() => onRecordNow(step.key)}
                            aria-label={locked || submitting || outOfOrder ? recordNowTooltip : recordNowLabel}
                          >
                            <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </span>
                      )}
                      <span className="inline-flex" title={scheduledTooltip}>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={scheduledDisabled}
                          onClick={() => onRecordScheduled(step.key)}
                          aria-label={scheduledTooltip}
                          className={
                            !scheduledDisabled
                              ? 'hover:bg-sky-100/70 dark:hover:bg-sky-500/15'
                              : ''
                          }
                        >
                          <CalendarClock
                            className={
                              !scheduledDisabled
                                ? 'h-3.5 w-3.5 text-sky-600 dark:text-sky-400'
                                : 'h-3.5 w-3.5'
                            }
                            aria-hidden="true"
                          />
                        </Button>
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={actionDisabled}
                        onClick={() => onEdit(step.key)}
                        aria-label={editManuallyLabel}
                        title={editManuallyLabel}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      {recorded && (
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={actionDisabled}
                          onClick={() => onClear(step.key)}
                          aria-label={clearLabel}
                          title={clearLabel}
                        >
                          <Trash2
                            className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400"
                            aria-hidden="true"
                          />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
