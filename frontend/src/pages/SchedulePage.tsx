import { useEffect, useMemo, useState, type FormEvent } from 'react';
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
import type { SelectOption } from '@/types/common';

const DEFAULT_TIMEZONE = 'America/Sao_Paulo';
const DEFAULT_START_TIME = '08:30';
const DEFAULT_LUNCH_START = '13:00';
const DEFAULT_LUNCH_END = '14:00';
const DEFAULT_END_TIME = '17:30';
const DEFAULT_DAILY_MINUTES = '480';
const DEFAULT_MIN_LUNCH_MINUTES = '60';
const DEFAULT_MIN_OVERTIME_MINUTES = '12';
const DEFAULT_MIN_OWED_MINUTES = '12';
const DEFAULT_WORKING_DAYS = [1, 2, 3, 4, 5];

const MIN_DAILY_MINUTES = 60;
const MAX_SCHEDULE_MINUTES = 999;
const MAX_TOLERANCE_MINUTES = 100;

const FALLBACK_TIMEZONES = [
  'America/Sao_Paulo',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Lisbon',
  'Europe/Berlin',
  'UTC',
];

const TIME_FORMAT_OPTIONS: SelectOption[] = [
  { value: '24h', label: '24-hour (17:30)' },
  { value: '12h', label: '12-hour (05:30 PM)' },
];

const THEME_OPTIONS: SelectOption[] = [
  { value: 'dark', label: 'Dark (Obsidian)' },
  { value: 'light', label: 'Light' },
];

const WEEKDAYS = [
  { value: 7, label: 'Sun' },
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
];

function getSupportedTimezoneList(): string[] {
  const intlWithSupported = Intl as typeof Intl & {
    supportedValuesOf?: (key: 'timeZone') => string[];
  };

  if (typeof intlWithSupported.supportedValuesOf === 'function')
    return intlWithSupported.supportedValuesOf('timeZone');

  return FALLBACK_TIMEZONES;
}

export function SchedulePage() {
  const notification = useNotification();
  const { showLoading, hideLoading } = useLoading();
  const { theme, timeFormat, setTheme, setTimeFormat } = usePreferences();

  const [timezone, setTimezone] = useState(DEFAULT_TIMEZONE);
  const [workingDays, setWorkingDays] = useState<number[]>(DEFAULT_WORKING_DAYS);
  const [expectedStartTime, setExpectedStartTime] = useState(DEFAULT_START_TIME);
  const [expectedLunchStart, setExpectedLunchStart] = useState(DEFAULT_LUNCH_START);
  const [expectedLunchEnd, setExpectedLunchEnd] = useState(DEFAULT_LUNCH_END);
  const [expectedEndTime, setExpectedEndTime] = useState(DEFAULT_END_TIME);
  const [expectedDailyMinutes, setExpectedDailyMinutes] = useState(DEFAULT_DAILY_MINUTES);
  const [minLunchMinutes, setMinLunchMinutes] = useState(DEFAULT_MIN_LUNCH_MINUTES);
  const [minOvertimeMinutes, setMinOvertimeMinutes] = useState(DEFAULT_MIN_OVERTIME_MINUTES);
  const [minOwedMinutes, setMinOwedMinutes] = useState(DEFAULT_MIN_OWED_MINUTES);
  const [saving, setSaving] = useState(false);

  const timezoneOptions = useMemo<SelectOption[]>(() => {
    const list = getSupportedTimezoneList();
    const withCurrent = list.includes(timezone) ? list : [timezone, ...list];
    return withCurrent.map(tz => ({ value: tz, label: tz }));
  }, [timezone]);

  useEffect(() => {
    let active = true;

    async function loadSchedule() {
      showLoading('Loading work schedule...');
      try {
        const dto = await scheduleService.getSchedule();

        if (!active) return;

        setTimezone(dto.timezone);
        setWorkingDays(dto.workingDays);
        setExpectedStartTime(dto.expectedStartTime);
        setExpectedLunchStart(dto.expectedLunchStart ?? DEFAULT_LUNCH_START);
        setExpectedLunchEnd(dto.expectedLunchEnd ?? DEFAULT_LUNCH_END);
        setExpectedEndTime(dto.expectedEndTime);
        setExpectedDailyMinutes(String(dto.expectedDailyMinutes));
        setMinLunchMinutes(String(dto.minLunchMinutes));
        setMinOvertimeMinutes(String(dto.minOvertimeMinutes));
        setMinOwedMinutes(String(dto.minOwedMinutes));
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

    const dailyMinutes = Number(expectedDailyMinutes);
    const lunchMinutes = Number(minLunchMinutes);
    const overtimeMinutes = Number(minOvertimeMinutes);
    const owedMinutes = Number(minOwedMinutes);

    if (
      !Number.isInteger(dailyMinutes) ||
      dailyMinutes < MIN_DAILY_MINUTES ||
      dailyMinutes > MAX_SCHEDULE_MINUTES
    ) {
      notification.warning(
        'Invalid expected daily minutes.',
        `Enter a whole number between ${MIN_DAILY_MINUTES} and ${MAX_SCHEDULE_MINUTES}.`,
      );
      return;
    }

    if (!Number.isInteger(lunchMinutes) || lunchMinutes < 0 || lunchMinutes > MAX_SCHEDULE_MINUTES) {
      notification.warning(
        'Invalid minimum lunch minutes.',
        `Enter a whole number between 0 and ${MAX_SCHEDULE_MINUTES}.`,
      );
      return;
    }

    if (
      !Number.isInteger(overtimeMinutes) ||
      overtimeMinutes < 0 ||
      overtimeMinutes > MAX_TOLERANCE_MINUTES
    ) {
      notification.warning(
        'Invalid minimum overtime.',
        `Enter a whole number between 0 and ${MAX_TOLERANCE_MINUTES}.`,
      );
      return;
    }

    if (!Number.isInteger(owedMinutes) || owedMinutes < 0 || owedMinutes > MAX_TOLERANCE_MINUTES) {
      notification.warning(
        'Invalid minimum hours owed.',
        `Enter a whole number between 0 and ${MAX_TOLERANCE_MINUTES}.`,
      );
      return;
    }

    setSaving(true);
    try {
      await scheduleService.updateSchedule({
        timezone,
        scheduleType: 'SPLIT',
        workingDays,
        expectedStartTime,
        expectedLunchStart,
        expectedLunchEnd,
        expectedEndTime,
        expectedDailyMinutes: dailyMinutes,
        minLunchMinutes: lunchMinutes,
        minOvertimeMinutes: overtimeMinutes,
        minOwedMinutes: owedMinutes,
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Work Schedule
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Configure display preferences, working days, expected daily hours, and tolerance thresholds.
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

      <form onSubmit={handleSaveSchedule} autoComplete="off">
        <Card>
          <CardHeader>
            <CardTitle>Schedule Configuration</CardTitle>
            <CardDescription>
              Default minimum lunch duration is 60 minutes (1 hour) and can be customized here.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <Select
              label="Timezone"
              required
              options={timezoneOptions}
              value={timezone}
              onChange={e => setTimezone(e.target.value)}
              helperText="Select your IANA timezone."
            />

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
                min={MIN_DAILY_MINUTES}
                max={MAX_SCHEDULE_MINUTES}
                required
                value={expectedDailyMinutes}
                onChange={e => setExpectedDailyMinutes(e.target.value)}
                helperText="60 to 999 minutes (480 = 8 hours)."
              />
              <Input
                label="Minimum lunch minutes"
                type="number"
                min={0}
                max={MAX_SCHEDULE_MINUTES}
                required
                value={minLunchMinutes}
                onChange={e => setMinLunchMinutes(e.target.value)}
                helperText="0 to 999 minutes (default is 60)."
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Minimum for overtime (minutes)"
                type="number"
                min={0}
                max={MAX_TOLERANCE_MINUTES}
                required
                value={minOvertimeMinutes}
                onChange={e => setMinOvertimeMinutes(e.target.value)}
                helperText="0 to 100 minutes (default is 12)."
              />
              <Input
                label="Minimum for hours owed (minutes)"
                type="number"
                min={0}
                max={MAX_TOLERANCE_MINUTES}
                required
                value={minOwedMinutes}
                onChange={e => setMinOwedMinutes(e.target.value)}
                helperText="0 to 100 minutes (default is 12)."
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
