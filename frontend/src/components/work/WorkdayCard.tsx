import { Pencil, Play, Trash2, type LucideIcon } from 'lucide-react';
import { Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui';
import type { TimeFormat } from '@/hooks/usePreferences';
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
  const formattedTime = formatDisplayTime(recordedValue, timeFormat);
  const canClear = recordedValue !== null;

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
            aria-label={`Record ${label} now`}
            title={`Record ${label} now`}
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={onEdit}
            aria-label={`Edit ${label} manually`}
            title={`Edit ${label} manually`}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          {canClear && (
            <Button
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={onClear}
              aria-label={`Clear ${label}`}
              title={`Clear ${label}`}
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
