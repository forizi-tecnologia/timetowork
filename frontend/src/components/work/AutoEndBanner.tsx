import { Clock, Pencil, Check } from 'lucide-react';
import { Button } from '@/components/ui';
import { useI18n } from '@/hooks/useI18n';
import type { TimeFormat } from '@/hooks/usePreferences';
import { interpolate } from '@/locales';
import type { WorkSessionDto } from '@/types/work';
import { formatDisplayTime, formatWorkDateDDMMYYYY, isoToLocalHHMM } from '@/utils/timeTracking';

export interface AutoEndBannerProps {
  pendingConfirmations: WorkSessionDto[];
  timeFormat: TimeFormat;
  confirmingDate: string | null;
  submitting: boolean;
  onEdit: (session: WorkSessionDto) => void;
  onConfirm: (workDate: string) => void;
}

export function AutoEndBanner({
  pendingConfirmations,
  timeFormat,
  confirmingDate,
  submitting,
  onEdit,
  onConfirm,
}: AutoEndBannerProps) {
  const { t } = useI18n();

  if (pendingConfirmations.length === 0) return null;

  return (
    <section
      role="region"
      aria-label={t.dashboard.autoEnd.regionAriaLabel}
      className="space-y-2.5"
    >
      {pendingConfirmations.map(session => {
        const formattedDate = formatWorkDateDDMMYYYY(session.workDate);
        const formattedTime = formatDisplayTime(isoToLocalHHMM(session.endTime), timeFormat);
        const message = interpolate(t.dashboard.autoEnd.bannerMessage, {
          date: formattedDate,
          time: formattedTime,
        });
        const confirmingThis = confirmingDate === session.workDate;

        return (
          <div
            key={session.workDate}
            className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between dark:border-amber-500/40 dark:bg-amber-500/10"
          >
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                <Clock className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                  {message}
                </p>
                <p className="text-xs text-amber-800/90 dark:text-amber-200/80">
                  {t.dashboard.autoEnd.subtitle}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
              <Button
                variant="secondary"
                size="sm"
                disabled={submitting}
                onClick={() => onEdit(session)}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.dashboard.autoEnd.editButton}</span>
              </Button>
              <Button
                variant="primary"
                size="sm"
                loading={confirmingThis}
                disabled={submitting}
                onClick={() => onConfirm(session.workDate)}
              >
                {!confirmingThis && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                <span>{t.dashboard.autoEnd.confirmButton}</span>
              </Button>
            </div>
          </div>
        );
      })}
    </section>
  );
}
