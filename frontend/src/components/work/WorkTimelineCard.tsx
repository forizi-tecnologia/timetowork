import { CheckCircle2, Clock, Pencil, Play, Trash2, type LucideIcon } from 'lucide-react';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui';
import { useI18n } from '@/hooks/useI18n';
import type { TimeFormat } from '@/hooks/usePreferences';
import { interpolate } from '@/locales';
import { formatDisplayTime, type WorkDayEvents, type WorkEventKey } from '@/utils/timeTracking';

export interface TimelineStepMeta {
  key: WorkEventKey;
  icon: LucideIcon;
}

export interface WorkTimelineCardProps {
  steps: readonly TimelineStepMeta[];
  events: WorkDayEvents;
  nextStep: WorkEventKey | null;
  timeFormat: TimeFormat;
  disabled: boolean;
  onRecordNow: (step: WorkEventKey) => void;
  onEdit: (step: WorkEventKey) => void;
  onClear: (step: WorkEventKey) => void;
}

export function WorkTimelineCard({
  steps,
  events,
  nextStep,
  timeFormat,
  disabled,
  onRecordNow,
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
            className="pointer-events-none absolute top-4 right-[12%] left-[12%] hidden h-0.5 bg-slate-200 sm:block dark:bg-slate-800"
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
              const label = t.dashboard.steps[step.key];
              const formattedTime = formatDisplayTime(recordedValue, timeFormat);
              const recordNowLabel = interpolate(t.dashboard.card.recordNowAria, { step: label });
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
                    className={`flex w-full flex-col justify-between rounded-xl border p-3 ${stepCardClass}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <Icon
                          className="h-3.5 w-3.5 shrink-0 text-sky-600 sm:hidden dark:text-sky-400"
                          aria-hidden="true"
                        />
                        <span className="truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
                          {label}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-0.5">
                        {!recorded && (
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={disabled}
                            onClick={() => onRecordNow(step.key)}
                            aria-label={recordNowLabel}
                            title={recordNowLabel}
                          >
                            <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={disabled}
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
                            disabled={disabled}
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

                    <p className="mt-2.5 text-center text-xl font-bold tabular-nums tracking-tight text-slate-900 dark:text-slate-100">
                      {formattedTime}
                    </p>

                    <div className="mt-2.5 flex items-center justify-center gap-1 text-[11px] font-medium">
                      {recorded ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          <span>{t.dashboard.timeline.statusRecorded}</span>
                        </span>
                      ) : current ? (
                        <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-300">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          <span>{interpolate(t.dashboard.timeline.statusNext, { step: label })}</span>
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">
                          {t.dashboard.timeline.statusPending}
                        </span>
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
