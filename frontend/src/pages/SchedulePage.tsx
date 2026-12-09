import { useEffect, useState, type FormEvent } from 'react';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Input,
  Select,
  TimeInput,
} from '@/components/ui';
import { useLoading } from '@/hooks/useLoading';
import { useNotification } from '@/hooks/useNotification';
import { usePreferences, type ThemeMode, type TimeFormat } from '@/hooks/usePreferences';
import { extractApiErrorMessage } from '@/services/apiClient';
import { scheduleService } from '@/services/scheduleService';
import type { ScheduleType } from '@/types/work';

const DEFAULT_TIMEZONE = 'America/Sao_Paulo';
const DEFAULT_START_TIME = '08:30';
const DEFAULT_LUNCH_START = '13:00';
const DEFAULT_LUNCH_END = '14:00';
const DEFAULT_END_TIME = '17:30';
const DEFAULT_DAILY_MINUTES = '480';
const DEFAULT_MIN_LUNCH_MINUTES = '60';
const DEFAULT_WORKING_DAYS = [1, 2, 3, 4, 5];

const TIME_FORMAT_OPTIONS = [
  { value: '24h', label: '24-hour (17:30)' },
  { value: '12h', label: '12-hour (05:30 PM)' },
];

const THEME_OPTIONS = [
  { value: 'dark', label: 'Dark (Obsidian)' },
  { value: 'light', label: 'Light' },
];

const SCHEDULE_TYPE_OPTIONS = [
  { value: 'SPLIT', label: 'Split shift (with lunch break)' },
  { value: 'CONTINUOUS', label: 'Continuous shift' },
];

const WEEKDAYS = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 7, label: 'Sun' },
];

export function SchedulePage() {
  const notification = useNotification();
  const { showLoading, hideLoading } = useLoading();
  const { theme, timeFormat, setTheme, setTimeFormat } = usePreferences();

  const [timezone, setTimezone] = useState(DEFAULT_TIMEZONE);
  const [scheduleType, setScheduleType] = useState<ScheduleType>('SPLIT');
  const [workingDays, setWorkingDays] = useState<number[]>(DEFAULT_WORKING_DAYS);
  const [expectedStartTime, setExpectedStartTime] = useState(DEFAULT_START_TIME);
  const [expectedLunchStart, setExpectedLunchStart] = useState(DEFAULT_LUNCH_START);
  const [expectedLunchEnd, setExpectedLunchEnd] = useState(DEFAULT_LUNCH_END);
  const [expectedEndTime, setExpectedEndTime] = useState(DEFAULT_END_TIME);
  const [expectedDailyMinutes, setExpectedDailyMinutes] = useState(DEFAULT_DAILY_MINUTES);
  const [minLunchMinutes, setMinLunchMinutes] = useState(DEFAULT_MIN_LUNCH_MINUTES);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadSchedule() {
      showLoading('Loading work schedule...');
      try {
        const dto = await scheduleService.getSchedule();

        if (!active) return;

        setTimezone(dto.timezone);
        setScheduleType(dto.scheduleType);
        setWorkingDays(dto.workingDays);
        setExpectedStartTime(dto.expectedStartTime);
        setExpectedLunchStart(dto.expectedLunchStart ?? DEFAULT_LUNCH_START);
        setExpectedLunchEnd(dto.expectedLunchEnd ?? DEFAULT_LUNCH_END);
        setExpectedEndTime(dto.expectedEndTime);
        setExpectedDailyMinutes(String(dto.expectedDailyMinutes));
        setMinLunchMinutes(String(dto.minLunchMinutes));
      } catch (error) {
        if (!active) return;

        notification.error(
          'Unable to load work schedule.',
          extractApiErrorMessage(error, 'Verify the API server is running.'),
        );
      } finally {
        if (active) hideLoading();
      }
    }

    void loadSchedule();
    return () => {
      active = false;
    };
  }, [showLoading, hideLoading, notification]);

  function toggleWorkingDay(day: number): void {
    setWorkingDays(prev =>
      prev.includes(day) ? prev.filter(item => item !== day) : [...prev, day].sort((a, b) => a - b),
    );
  }

  async function handleSaveSchedule(event: FormEvent): Promise<void> {
    event.preventDefault();

    if (saving) return;

    if (workingDays.length === 0) {
      notification.warning('Working days required.', 'Select at least one working day.');
      return;
    }

    const isSplitSchedule = scheduleType === 'SPLIT';

    setSaving(true);
    try {
      await scheduleService.updateSchedule({
        timezone: timezone.trim(),
        scheduleType,
        workingDays,
        expectedStartTime,
        expectedLunchStart: isSplitSchedule ? expectedLunchStart : null,
        expectedLunchEnd: isSplitSchedule ? expectedLunchEnd : null,
        expectedEndTime,
        expectedDailyMinutes: Number(expectedDailyMinutes),
        minLunchMinutes: Number(minLunchMinutes),
      });
      notification.success('Work schedule saved.');
    } catch (error) {
      notification.error(
        'Unable to save work schedule.',
        extractApiErrorMessage(error, 'Check the configured times and try again.'),
      );
    } finally {
      setSaving(false);
    }
  }

  const showSplitLunchFields = scheduleType === 'SPLIT';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Work Schedule
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Configure display preferences, working days, shifts, expected daily hours, and minimum lunch duration.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Display Preferences</CardTitle>
          <CardDescription>
            Choose how timestamps are entered and displayed across the application.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Time format"
            options={TIME_FORMAT_OPTIONS}
            value={timeFormat}
            onChange={e => setTimeFormat(e.target.value as TimeFormat)}
            helperText="Controls both clock display and manual time inputs."
          />
          <Select
            label="Theme"
            options={THEME_OPTIONS}
            value={theme}
            onChange={e => setTheme(e.target.value as ThemeMode)}
            helperText="Switch between dark and light appearance."
          />
        </CardContent>
      </Card>

      <form onSubmit={handleSaveSchedule}>
        <Card>
          <CardHeader>
            <CardTitle>Schedule Configuration</CardTitle>
            <CardDescription>
              Default minimum lunch duration is 60 minutes (1 hour) and can be customized here.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Timezone"
                required
                value={timezone}
                onChange={e => setTimezone(e.target.value)}
                helperText="IANA timezone, e.g. America/Sao_Paulo"
              />
              <Select
                label="Schedule type"
                required
                options={SCHEDULE_TYPE_OPTIONS}
                value={scheduleType}
                onChange={e => setScheduleType(e.target.value as ScheduleType)}
              />
            </div>

            <div className="space-y-2">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Working days <span className="text-rose-600 dark:text-rose-400">*</span>
              </span>
              <div className="flex flex-wrap gap-2">
                {WEEKDAYS.map(day => {
                  const selected = workingDays.includes(day.value);
                  const dayButtonClass = selected
                    ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-obsidian-800 dark:text-slate-300 dark:hover:bg-slate-700';

                  return (
                    <button
                      key={day.value}
                      type="button"
                      onClick={() => toggleWorkingDay(day.value)}
                      aria-pressed={selected}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${dayButtonClass}`}
                    >
                      {day.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <TimeInput
                label="Expected start"
                required
                timeFormat={timeFormat}
                value={expectedStartTime}
                onChange={setExpectedStartTime}
              />
              {showSplitLunchFields && (
                <>
                  <TimeInput
                    label="Expected lunch start"
                    required
                    timeFormat={timeFormat}
                    value={expectedLunchStart}
                    onChange={setExpectedLunchStart}
                  />
                  <TimeInput
                    label="Expected lunch end"
                    required
                    timeFormat={timeFormat}
                    value={expectedLunchEnd}
                    onChange={setExpectedLunchEnd}
                  />
                </>
              )}
              <TimeInput
                label="Expected end"
                required
                timeFormat={timeFormat}
                value={expectedEndTime}
                onChange={setExpectedEndTime}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Expected daily minutes"
                type="number"
                min={60}
                max={1440}
                required
                value={expectedDailyMinutes}
                onChange={e => setExpectedDailyMinutes(e.target.value)}
                helperText="480 minutes equals 8 hours per workday."
              />
              <Input
                label="Minimum lunch minutes"
                type="number"
                min={0}
                max={360}
                required
                value={minLunchMinutes}
                onChange={e => setMinLunchMinutes(e.target.value)}
                helperText="Default minimum lunch break is 60 minutes."
              />
            </div>
          </CardContent>
          <CardFooter>
            <Button type="submit" variant="primary" loading={saving}>
              Save work schedule
            </Button>
          </CardFooter>
        </Card>
      </form>
    </div>
  );
}
