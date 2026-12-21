import { CalendarClock, CheckCircle2, Clock, Edit3, Lock, Play } from 'lucide-react';
import { Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui';
import { useI18n } from '@/hooks/useI18n';
import type { TimeFormat } from '@/hooks/usePreferences';
import { interpolate } from '@/locales';
import {
  formatDisplayTime,
  formatDuration,
  type WorkEventKey,
  type WorkdayPhase,
} from '@/utils/timeTracking';

export interface LiveTimerCardProps {
  workedMinutes: number;
  expectedDailyMinutes: number;
  progressPercent: number;
  phase: WorkdayPhase;
  nextStep: WorkEventKey | null;
  scheduledTime: string | null;
  timeFormat: TimeFormat;
  locked: boolean;
  submitting: boolean;
  onQuickPunch: (step: WorkEventKey) => void;
  onRecordScheduled: (step: WorkEventKey) => void;
  onOpenManual: (step: WorkEventKey) => void;
}

const RING_RADIUS = 70;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

interface ScheduledTooltipMessages {
  dateLocked: string;
  savingEntry: string;
  scheduledUnavailable: string;
  recordScheduledAria: string;
}

function resolveScheduledTooltip(
  nextStep: WorkEventKey | null,
  nextStepLabel: string,
  formattedScheduledTime: string | null,
  locked: boolean,
  submitting: boolean,
  messages: ScheduledTooltipMessages,
): string {
  if (!nextStep) return '';

  if (locked) return messages.dateLocked;

  if (submitting) return messages.savingEntry;

  if (!formattedScheduledTime)
    return interpolate(messages.scheduledUnavailable, { step: nextStepLabel });

  return interpolate(messages.recordScheduledAria, {
    step: nextStepLabel,
    time: formattedScheduledTime,
  });
}

export function LiveTimerCard({
  workedMinutes,
  expectedDailyMinutes,
  progressPercent,
  phase,
  nextStep,
  scheduledTime,
  timeFormat,
  locked,
  submitting,
  onQuickPunch,
  onRecordScheduled,
  onOpenManual,
}: LiveTimerCardProps) {
  const { t } = useI18n();
  const dashOffset = RING_CIRCUMFERENCE * (1 - progressPercent / 100);
  const workedLabel = workedMinutes > 0 ? formatDuration(workedMinutes) : '0m';
  const targetLabel = interpolate(t.dashboard.timer.targetLabel, {
    duration: formatDuration(expectedDailyMinutes),
  });
  const actionDisabled = locked || submitting;
  const nextStepLabel = nextStep ? t.dashboard.steps[nextStep] : '';
  const formattedScheduledTime = scheduledTime ? formatDisplayTime(scheduledTime, timeFormat) : null;
  const scheduledDisabled = actionDisabled || !formattedScheduledTime;
  const scheduledTooltip = resolveScheduledTooltip(
    nextStep,
    nextStepLabel,
    formattedScheduledTime,
    locked,
    submitting,
    t.dashboard.card,
  );
  const ringStrokeClass =
    phase === 'on_time_off'
      ? 'stroke-amber-500 dark:stroke-amber-400'
      : phase === 'completed'
        ? 'stroke-emerald-500 dark:stroke-emerald-400'
        : 'stroke-sky-500 dark:stroke-sky-400';

  return (
    <Card className="flex flex-col justify-between">
      <CardHeader className="flex flex-row items-center justify-between gap-2 border-b-0 pt-4 pb-1">
        <CardTitle className="flex min-w-0 items-center gap-2 text-sm leading-tight font-semibold">
          <Clock className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          <span>{t.dashboard.timer.title}</span>
        </CardTitle>

        {locked && (
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-obsidian-800 dark:text-slate-300">
            <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>{t.dashboard.timer.lockedBadge}</span>
          </span>
        )}
      </CardHeader>

      <CardContent className="flex flex-1 flex-col items-center justify-center gap-4 pt-2 pb-5">
        <div className="relative flex h-40 w-40 items-center justify-center">
          <svg
            viewBox="0 0 168 168"
            className="h-full w-full -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="84"
              cy="84"
              r={RING_RADIUS}
              fill="none"
              strokeWidth="11"
              className="stroke-slate-100 dark:stroke-obsidian-800"
            />
            <circle
              cx="84"
              cy="84"
              r={RING_RADIUS}
              fill="none"
              strokeWidth="11"
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
              className={`${ringStrokeClass} transition-all duration-500 dark:drop-shadow-[0_0_8px_rgba(56,189,248,0.45)]`}
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t.dashboard.timer.workedLabel}
            </span>
            <span className="mt-0.5 text-2xl font-bold tabular-nums tracking-tight text-slate-900 dark:text-slate-100">
              {workedLabel}
            </span>
            <span className="mt-0.5 text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
              {targetLabel}
            </span>
          </div>
        </div>

        {nextStep ? (
          <div className="flex w-full items-center justify-center gap-1.5">
            <Button
              variant="primary"
              size="sm"
              disabled={actionDisabled}
              loading={submitting}
              onClick={() => onQuickPunch(nextStep)}
              className="h-8 min-w-0 flex-1 px-2.5"
            >
              {!submitting && <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              <span>{t.dashboard.timer.punchAction[nextStep]}</span>
            </Button>

            <Button
              variant="secondary"
              size="sm"
              disabled={actionDisabled}
              onClick={() => onOpenManual(nextStep)}
              aria-label={interpolate(t.dashboard.timer.manualAriaLabel, { step: nextStepLabel })}
              className="h-8 px-2.5"
            >
              <Edit3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t.dashboard.timer.manualButton}</span>
            </Button>

            <span className="inline-flex shrink-0" title={scheduledTooltip}>
              <Button
                variant="secondary"
                size="icon"
                disabled={scheduledDisabled}
                onClick={() => onRecordScheduled(nextStep)}
                aria-label={scheduledTooltip}
                className="h-8 w-8"
              >
                <CalendarClock
                  className={
                    !scheduledDisabled
                      ? 'h-4 w-4 text-sky-600 dark:text-sky-400'
                      : 'h-4 w-4'
                  }
                  aria-hidden="true"
                />
              </Button>
            </span>
          </div>
        ) : (
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-1.5 text-sm font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>{t.dashboard.timer.completedBadge}</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
