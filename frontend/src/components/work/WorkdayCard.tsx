import { Pencil, Play, Trash2, type LucideIcon } from 'lucide-react';
import { Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui';
import { useI18n } from '@/hooks/useI18n';
import type { TimeFormat } from '@/hooks/usePreferences';
import { interpolate } from '@/locales';
import { formatDisplayTime } from '@/utils/timeTracking';

export interface WorkdayCardProps {
  label: string;
  icon: LucideIcon;
  recordedValue: string | null;
  timeFormat: TimeFormat;
  disabled: boolean;
  onRecordNow: () => void;
  onEdit: () => void;
  onClear: () => void;
}

export function WorkdayCard({
  label,
  icon: Icon,
  recordedValue,
  timeFormat,
  disabled,
  onRecordNow,
  onEdit,
  onClear,
}: WorkdayCardProps) {
  const { t } = useI18n();
  const formattedTime = formatDisplayTime(recordedValue, timeFormat);
  const canClear = recordedValue !== null;
  const recordNowLabel = interpolate(t.dashboard.card.recordNowAria, { step: label });
  const editManuallyLabel = interpolate(t.dashboard.card.editManuallyAria, { step: label });
  const clearLabel = interpolate(t.dashboard.card.clearAria, { step: label });

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle>{label}</CardTitle>
        <Icon className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
      </CardHeader>
      <CardContent className="flex items-end justify-between gap-2">
        <p className="text-2xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-slate-100">
          {formattedTime}
        </p>

        <div className="flex items-center gap-1">
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={onRecordNow}
            aria-label={recordNowLabel}
            title={recordNowLabel}
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={onEdit}
            aria-label={editManuallyLabel}
            title={editManuallyLabel}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          {canClear && (
            <Button
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={onClear}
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
      </CardContent>
    </Card>
  );
}
