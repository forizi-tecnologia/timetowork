import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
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
import { useI18n } from '@/hooks/useI18n';
import { useLoading } from '@/hooks/useLoading';
import { useNotification } from '@/hooks/useNotification';
import { usePreferences, type ThemeMode, type TimeFormat } from '@/hooks/usePreferences';
import { interpolate } from '@/locales';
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
  const { t, translateApiError } = useI18n();
  const i18nRef = useRef({ t, translateApiError });

  useEffect(() => {
    i18nRef.current = { t, translateApiError };
  }, [t, translateApiError]);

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

  const timeFormatOptions = useMemo<SelectOption[]>(
    () => [
      { value: '24h', label: t.schedule.displayPreferences.timeFormat24h },
      { value: '12h', label: t.schedule.displayPreferences.timeFormat12h },
    ],
    [t],
  );

  const themeOptions = useMemo<SelectOption[]>(
    () => [
      { value: 'dark', label: t.schedule.displayPreferences.themeDark },
      { value: 'light', label: t.schedule.displayPreferences.themeLight },
    ],
    [t],
  );

  const weekdays = useMemo(
    () => [
      { value: 7, label: t.schedule.configuration.weekdays.sun },
      { value: 1, label: t.schedule.configuration.weekdays.mon },
      { value: 2, label: t.schedule.configuration.weekdays.tue },
      { value: 3, label: t.schedule.configuration.weekdays.wed },
      { value: 4, label: t.schedule.configuration.weekdays.thu },
      { value: 5, label: t.schedule.configuration.weekdays.fri },
      { value: 6, label: t.schedule.configuration.weekdays.sat },
    ],
    [t],
  );

  const timezoneOptions = useMemo<SelectOption[]>(() => {
    const list = getSupportedTimezoneList();
    const withCurrent = list.includes(timezone) ? list : [timezone, ...list];
    return withCurrent.map(tz => ({ value: tz, label: tz }));
  }, [timezone]);

  useEffect(() => {
    let active = true;

    async function loadSchedule() {
      const { t: dict, translateApiError: translateError } = i18nRef.current;
      showLoading(dict.schedule.loadingMessage);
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
          dict.schedule.loadErrorTitle,
          translateError(error, dict.schedule.loadErrorFallback),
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
      notification.warning(
        t.schedule.validation.workingDaysRequiredTitle,
        t.schedule.validation.workingDaysRequiredMessage,
      );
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
        t.schedule.validation.invalidDailyMinutesTitle,
        interpolate(t.schedule.validation.invalidDailyMinutesMessage, {
          min: MIN_DAILY_MINUTES,
          max: MAX_SCHEDULE_MINUTES,
        }),
      );
      return;
    }

    if (!Number.isInteger(lunchMinutes) || lunchMinutes < 0 || lunchMinutes > MAX_SCHEDULE_MINUTES) {
      notification.warning(
        t.schedule.validation.invalidMinLunchTitle,
        interpolate(t.schedule.validation.invalidMinLunchMessage, { max: MAX_SCHEDULE_MINUTES }),
      );
      return;
    }

    if (
      !Number.isInteger(overtimeMinutes) ||
      overtimeMinutes < 0 ||
      overtimeMinutes > MAX_TOLERANCE_MINUTES
    ) {
      notification.warning(
        t.schedule.validation.invalidMinOvertimeTitle,
        interpolate(t.schedule.validation.invalidMinOvertimeMessage, {
          max: MAX_TOLERANCE_MINUTES,
        }),
      );
      return;
    }

    if (!Number.isInteger(owedMinutes) || owedMinutes < 0 || owedMinutes > MAX_TOLERANCE_MINUTES) {
      notification.warning(
        t.schedule.validation.invalidMinOwedTitle,
        interpolate(t.schedule.validation.invalidMinOwedMessage, { max: MAX_TOLERANCE_MINUTES }),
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
      notification.success(t.schedule.notifications.saved);
    } catch (error) {
      notification.error(
        t.schedule.notifications.saveErrorTitle,
        translateApiError(error, t.schedule.notifications.saveErrorFallback),
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {t.schedule.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {t.schedule.subtitle}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t.schedule.displayPreferences.title}</CardTitle>
          <CardDescription>
            {t.schedule.displayPreferences.description}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Select
            label={t.schedule.displayPreferences.timeFormatLabel}
            options={timeFormatOptions}
            value={timeFormat}
            onChange={e => setTimeFormat(e.target.value as TimeFormat)}
            helperText={t.schedule.displayPreferences.timeFormatHelper}
          />
          <Select
            label={t.schedule.displayPreferences.themeLabel}
            options={themeOptions}
            value={theme}
            onChange={e => setTheme(e.target.value as ThemeMode)}
            helperText={t.schedule.displayPreferences.themeHelper}
          />
        </CardContent>
      </Card>

      <form onSubmit={handleSaveSchedule} autoComplete="off">
        <Card>
          <CardHeader>
            <CardTitle>{t.schedule.configuration.title}</CardTitle>
            <CardDescription>
              {t.schedule.configuration.description}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <Select
              label={t.schedule.configuration.timezoneLabel}
              required
              options={timezoneOptions}
              value={timezone}
              onChange={e => setTimezone(e.target.value)}
              helperText={t.schedule.configuration.timezoneHelper}
            />

            <div className="space-y-2">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {t.schedule.configuration.workingDaysLabel}{' '}
                <span className="text-rose-600 dark:text-rose-400">*</span>
              </span>
              <div className="flex flex-wrap gap-2">
                {weekdays.map(day => {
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
                label={t.schedule.configuration.expectedStartLabel}
                required
                timeFormat={timeFormat}
                value={expectedStartTime}
                onChange={setExpectedStartTime}
              />
              <TimeInput
                label={t.schedule.configuration.expectedLunchStartLabel}
                required
                timeFormat={timeFormat}
                value={expectedLunchStart}
                onChange={setExpectedLunchStart}
              />
              <TimeInput
                label={t.schedule.configuration.expectedLunchEndLabel}
                required
                timeFormat={timeFormat}
                value={expectedLunchEnd}
                onChange={setExpectedLunchEnd}
              />
              <TimeInput
                label={t.schedule.configuration.expectedEndLabel}
                required
                timeFormat={timeFormat}
                value={expectedEndTime}
                onChange={setExpectedEndTime}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={t.schedule.configuration.expectedDailyMinutesLabel}
                type="number"
                min={MIN_DAILY_MINUTES}
                max={MAX_SCHEDULE_MINUTES}
                required
                value={expectedDailyMinutes}
                onChange={e => setExpectedDailyMinutes(e.target.value)}
                helperText={t.schedule.configuration.expectedDailyMinutesHelper}
              />
              <Input
                label={t.schedule.configuration.minLunchMinutesLabel}
                type="number"
                min={0}
                max={MAX_SCHEDULE_MINUTES}
                required
                value={minLunchMinutes}
                onChange={e => setMinLunchMinutes(e.target.value)}
                helperText={t.schedule.configuration.minLunchMinutesHelper}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={t.schedule.configuration.minOvertimeMinutesLabel}
                type="number"
                min={0}
                max={MAX_TOLERANCE_MINUTES}
                required
                value={minOvertimeMinutes}
                onChange={e => setMinOvertimeMinutes(e.target.value)}
                helperText={t.schedule.configuration.minOvertimeMinutesHelper}
              />
              <Input
                label={t.schedule.configuration.minOwedMinutesLabel}
                type="number"
                min={0}
                max={MAX_TOLERANCE_MINUTES}
                required
                value={minOwedMinutes}
                onChange={e => setMinOwedMinutes(e.target.value)}
                helperText={t.schedule.configuration.minOwedMinutesHelper}
              />
            </div>
          </CardContent>
          <CardFooter>
            <Button type="submit" variant="primary" loading={saving}>
              {t.schedule.configuration.saveButton}
            </Button>
          </CardFooter>
        </Card>
      </form>
    </div>
  );
}
