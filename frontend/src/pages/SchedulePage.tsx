import { Clock, Coffee, Globe } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Select,
  TimeInput,
} from '@/components/ui';
import { useI18n } from '@/hooks/useI18n';
import { useLoading } from '@/hooks/useLoading';
import { useNotification } from '@/hooks/useNotification';
import { usePreferences, type TimeFormat } from '@/hooks/usePreferences';
import { interpolate, type TranslationSchema } from '@/locales';
import { scheduleService } from '@/services/scheduleService';
import type { SelectOption } from '@/types/common';
import type { SnackBreakMode, UpdateWorkScheduleRequest, WorkScheduleDto } from '@/types/work';
import { formatDuration, toMinutes } from '@/utils/timeTracking';

const DEFAULT_TIMEZONE = 'America/Sao_Paulo';
const DEFAULT_START_TIME = '09:00';
const DEFAULT_LUNCH_START = '13:00';
const DEFAULT_LUNCH_END = '14:00';
const DEFAULT_END_TIME = '18:00';
const DEFAULT_MIN_LUNCH_MINUTES = 60;
const DEFAULT_MIN_OVERTIME_MINUTES = 12;
const DEFAULT_MIN_OWED_MINUTES = 12;
const DEFAULT_SNACK_BREAK_MODE: SnackBreakMode = 'TWO_PERIODS';
const DEFAULT_SNACK_BREAK_MINUTES = 15;
const DEFAULT_WORKING_DAYS = [1, 2, 3, 4, 5];

const MIN_DAILY_MINUTES = 60;
const MAX_SCHEDULE_MINUTES = 999;
const MAX_TOLERANCE_MINUTES = 100;
const MAX_SNACK_BREAK_MINUTES = 120;

const SNACK_MODE_ORDER: readonly SnackBreakMode[] = ['TWO_PERIODS', 'SINGLE_PERIOD'];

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

interface ScheduleFormValues {
  timezone: string;
  workingDays: number[];
  expectedStartTime: string;
  expectedLunchStart: string;
  expectedLunchEnd: string;
  expectedEndTime: string;
  minLunchMinutes: string;
  minOvertimeMinutes: string;
  minOwedMinutes: string;
  snackBreakMode: SnackBreakMode;
  snackBreakMinutes: string;
}

interface ScheduleFieldErrors {
  minLunchMinutes?: string;
  minOvertimeMinutes?: string;
  minOwedMinutes?: string;
  snackBreakMinutes?: string;
}

const DEFAULT_FORM_VALUES: ScheduleFormValues = {
  timezone: DEFAULT_TIMEZONE,
  workingDays: [...DEFAULT_WORKING_DAYS],
  expectedStartTime: DEFAULT_START_TIME,
  expectedLunchStart: DEFAULT_LUNCH_START,
  expectedLunchEnd: DEFAULT_LUNCH_END,
  expectedEndTime: DEFAULT_END_TIME,
  minLunchMinutes: String(DEFAULT_MIN_LUNCH_MINUTES),
  minOvertimeMinutes: String(DEFAULT_MIN_OVERTIME_MINUTES),
  minOwedMinutes: String(DEFAULT_MIN_OWED_MINUTES),
  snackBreakMode: DEFAULT_SNACK_BREAK_MODE,
  snackBreakMinutes: String(DEFAULT_SNACK_BREAK_MINUTES),
};

function getSupportedTimezoneList(): string[] {
  const intlWithSupported = Intl as typeof Intl & {
    supportedValuesOf?: (key: 'timeZone') => string[];
  };

  if (typeof intlWithSupported.supportedValuesOf === 'function')
    return intlWithSupported.supportedValuesOf('timeZone');

  return FALLBACK_TIMEZONES;
}

function dtoToFormValues(dto: WorkScheduleDto): ScheduleFormValues {
  return {
    timezone: dto.timezone,
    workingDays: [...dto.workingDays].sort((a, b) => a - b),
    expectedStartTime: dto.expectedStartTime,
    expectedLunchStart: dto.expectedLunchStart ?? DEFAULT_LUNCH_START,
    expectedLunchEnd: dto.expectedLunchEnd ?? DEFAULT_LUNCH_END,
    expectedEndTime: dto.expectedEndTime,
    minLunchMinutes: String(dto.minLunchMinutes),
    minOvertimeMinutes: String(dto.minOvertimeMinutes),
    minOwedMinutes: String(dto.minOwedMinutes),
    snackBreakMode: dto.snackBreakMode ?? DEFAULT_SNACK_BREAK_MODE,
    snackBreakMinutes: String(dto.snackBreakMinutes ?? DEFAULT_SNACK_BREAK_MINUTES),
  };
}

function parseIntegerInRange(raw: string, min: number, max: number): number | null {
  const trimmed = raw.trim();

  if (!trimmed) return null;

  const parsed = Number(trimmed);

  if (!Number.isInteger(parsed) || parsed < min || parsed > max) return null;

  return parsed;
}

function computeExpectedDailyMinutes(
  start: string,
  lunchStart: string,
  lunchEnd: string,
  end: string,
): number | null {
  const startMin = toMinutes(start);
  const lunchStartMin = toMinutes(lunchStart);
  const lunchEndMin = toMinutes(lunchEnd);
  const endMin = toMinutes(end);

  if (startMin === -1 || lunchStartMin === -1 || lunchEndMin === -1 || endMin === -1)
    return null;

  if (startMin >= lunchStartMin || lunchStartMin >= lunchEndMin || lunchEndMin >= endMin)
    return null;

  return lunchStartMin - startMin + (endMin - lunchEndMin);
}

function formatWorkingDaysCount(
  count: number,
  dict: TranslationSchema['schedule']['configuration'],
): string {
  if (count === 0) return dict.workingDaysCountZero;

  if (count === 1) return dict.workingDaysCountOne;

  return interpolate(dict.workingDaysCountMany, { count });
}

export function SchedulePage() {
  const notification = useNotification();
  const { showLoading, hideLoading } = useLoading();
  const { timeFormat, setTimeFormat } = usePreferences();
  const { t, translateApiError } = useI18n();
  const i18nRef = useRef({ t, translateApiError });
  const snackModeLabelId = useId();
  const snackRadioRefs = useRef<Record<SnackBreakMode, HTMLButtonElement | null>>({
    TWO_PERIODS: null,
    SINGLE_PERIOD: null,
  });

  useEffect(() => {
    i18nRef.current = { t, translateApiError };
  }, [t, translateApiError]);

  const [lastSavedValues, setLastSavedValues] = useState<ScheduleFormValues>(DEFAULT_FORM_VALUES);
  const [timezone, setTimezone] = useState(DEFAULT_FORM_VALUES.timezone);
  const [workingDays, setWorkingDays] = useState<number[]>(DEFAULT_FORM_VALUES.workingDays);
  const [expectedStartTime, setExpectedStartTime] = useState(DEFAULT_FORM_VALUES.expectedStartTime);
  const [expectedLunchStart, setExpectedLunchStart] = useState(
    DEFAULT_FORM_VALUES.expectedLunchStart,
  );
  const [expectedLunchEnd, setExpectedLunchEnd] = useState(DEFAULT_FORM_VALUES.expectedLunchEnd);
  const [expectedEndTime, setExpectedEndTime] = useState(DEFAULT_FORM_VALUES.expectedEndTime);
  const [minLunchMinutes, setMinLunchMinutes] = useState(DEFAULT_FORM_VALUES.minLunchMinutes);
  const [minOvertimeMinutes, setMinOvertimeMinutes] = useState(
    DEFAULT_FORM_VALUES.minOvertimeMinutes,
  );
  const [minOwedMinutes, setMinOwedMinutes] = useState(DEFAULT_FORM_VALUES.minOwedMinutes);
  const [snackBreakMode, setSnackBreakMode] = useState<SnackBreakMode>(
    DEFAULT_FORM_VALUES.snackBreakMode,
  );
  const [snackBreakMinutes, setSnackBreakMinutes] = useState(DEFAULT_FORM_VALUES.snackBreakMinutes);
  const [fieldErrors, setFieldErrors] = useState<ScheduleFieldErrors>({});
  const [saving, setSaving] = useState(false);

  const applyFormValues = useCallback((values: ScheduleFormValues) => {
    setTimezone(values.timezone);
    setWorkingDays([...values.workingDays]);
    setExpectedStartTime(values.expectedStartTime);
    setExpectedLunchStart(values.expectedLunchStart);
    setExpectedLunchEnd(values.expectedLunchEnd);
    setExpectedEndTime(values.expectedEndTime);
    setMinLunchMinutes(values.minLunchMinutes);
    setMinOvertimeMinutes(values.minOvertimeMinutes);
    setMinOwedMinutes(values.minOwedMinutes);
    setSnackBreakMode(values.snackBreakMode);
    setSnackBreakMinutes(values.snackBreakMinutes);
    setFieldErrors({});
  }, []);

  const timeFormatOptions = useMemo<SelectOption[]>(
    () => [
      { value: '24h', label: t.schedule.displayPreferences.timeFormat24h },
      { value: '12h', label: t.schedule.displayPreferences.timeFormat12h },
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

        const nextValues = dtoToFormValues(dto);
        setLastSavedValues(nextValues);
        applyFormValues(nextValues);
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
  }, [showLoading, hideLoading, notification, applyFormValues]);

  function toggleWorkingDay(day: number): void {
    setWorkingDays(prev =>
      prev.includes(day) ? prev.filter(item => item !== day) : [...prev, day].sort((a, b) => a - b),
    );
  }

  function handleSnackModeKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ): void {
    const isNext = event.key === 'ArrowRight' || event.key === 'ArrowDown';
    const isPrev = event.key === 'ArrowLeft' || event.key === 'ArrowUp';

    if (!isNext && !isPrev) return;

    event.preventDefault();
    const delta = isNext ? 1 : -1;
    const nextIndex = (currentIndex + delta + SNACK_MODE_ORDER.length) % SNACK_MODE_ORDER.length;
    const nextMode = SNACK_MODE_ORDER[nextIndex];
    setSnackBreakMode(nextMode);
    snackRadioRefs.current[nextMode]?.focus();
  }

  function handleCancel(): void {
    if (saving) return;

    applyFormValues(lastSavedValues);
  }

  function clearFieldError(field: keyof ScheduleFieldErrors): void {
    setFieldErrors(prev => {
      if (!prev[field]) return prev;

      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  const computedDailyMinutes = useMemo(
    () =>
      computeExpectedDailyMinutes(
        expectedStartTime,
        expectedLunchStart,
        expectedLunchEnd,
        expectedEndTime,
      ),
    [expectedStartTime, expectedLunchStart, expectedLunchEnd, expectedEndTime],
  );

  async function handleSaveSchedule(event: FormEvent): Promise<void> {
    event.preventDefault();

    if (saving) return;

    if (computedDailyMinutes === null) {
      notification.warning(
        t.schedule.validation.invalidExpectedTimesTitle,
        t.schedule.validation.invalidExpectedTimesOrderMessage,
      );
      return;
    }

    if (computedDailyMinutes < MIN_DAILY_MINUTES || computedDailyMinutes > MAX_SCHEDULE_MINUTES) {
      notification.warning(
        t.schedule.validation.invalidExpectedTimesTitle,
        interpolate(t.schedule.validation.invalidExpectedDailyRangeMessage, {
          min: MIN_DAILY_MINUTES,
          max: MAX_SCHEDULE_MINUTES,
        }),
      );
      return;
    }

    if (workingDays.length === 0) {
      notification.warning(
        t.schedule.validation.workingDaysRequiredTitle,
        t.schedule.validation.workingDaysRequiredMessage,
      );
      return;
    }

    const lunchMinutes = parseIntegerInRange(minLunchMinutes, 0, MAX_SCHEDULE_MINUTES);

    if (lunchMinutes === null) {
      const message = interpolate(t.schedule.validation.invalidMinLunchMessage, {
        max: MAX_SCHEDULE_MINUTES,
      });
      setFieldErrors({ minLunchMinutes: message });
      notification.warning(t.schedule.validation.invalidMinLunchTitle, message);
      return;
    }

    const overtimeMinutes = parseIntegerInRange(minOvertimeMinutes, 0, MAX_TOLERANCE_MINUTES);

    if (overtimeMinutes === null) {
      const message = interpolate(t.schedule.validation.invalidMinOvertimeMessage, {
        max: MAX_TOLERANCE_MINUTES,
      });
      setFieldErrors({ minOvertimeMinutes: message });
      notification.warning(t.schedule.validation.invalidMinOvertimeTitle, message);
      return;
    }

    const owedMinutes = parseIntegerInRange(minOwedMinutes, 0, MAX_TOLERANCE_MINUTES);

    if (owedMinutes === null) {
      const message = interpolate(t.schedule.validation.invalidMinOwedMessage, {
        max: MAX_TOLERANCE_MINUTES,
      });
      setFieldErrors({ minOwedMinutes: message });
      notification.warning(t.schedule.validation.invalidMinOwedTitle, message);
      return;
    }

    const snackMinutes = parseIntegerInRange(snackBreakMinutes, 0, MAX_SNACK_BREAK_MINUTES);

    if (snackMinutes === null) {
      const message = interpolate(t.schedule.validation.invalidSnackMinutesMessage, {
        max: MAX_SNACK_BREAK_MINUTES,
      });
      setFieldErrors({ snackBreakMinutes: message });
      notification.warning(t.schedule.validation.invalidSnackMinutesTitle, message);
      return;
    }

    setFieldErrors({});
    setSaving(true);

    const payload: UpdateWorkScheduleRequest = {
      timezone,
      scheduleType: 'SPLIT',
      workingDays,
      expectedStartTime,
      expectedLunchStart,
      expectedLunchEnd,
      expectedEndTime,
      expectedDailyMinutes: computedDailyMinutes,
      minLunchMinutes: lunchMinutes,
      minOvertimeMinutes: overtimeMinutes,
      minOwedMinutes: owedMinutes,
      snackBreakMode,
      snackBreakMinutes: snackMinutes,
    };

    try {
      const saved = await scheduleService.updateSchedule(payload);
      const savedFormValues = dtoToFormValues(saved);
      setLastSavedValues(savedFormValues);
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

  const workingDaysCaption = formatWorkingDaysCount(workingDays.length, t.schedule.configuration);
  const workingDaysCaptionClass =
    workingDays.length === 0
      ? 'text-rose-600 dark:text-rose-400'
      : 'text-slate-500 dark:text-slate-400';

  const expectedTimeFields = [
    {
      key: 'start',
      label: t.schedule.configuration.expectedStartLabel,
      sublabel: t.schedule.expectedTimes.startSublabel,
      value: expectedStartTime,
      onChange: setExpectedStartTime,
    },
    {
      key: 'lunchStart',
      label: t.schedule.configuration.expectedLunchStartLabel,
      sublabel: t.schedule.expectedTimes.lunchStartSublabel,
      value: expectedLunchStart,
      onChange: setExpectedLunchStart,
    },
    {
      key: 'lunchEnd',
      label: t.schedule.configuration.expectedLunchEndLabel,
      sublabel: t.schedule.expectedTimes.lunchEndSublabel,
      value: expectedLunchEnd,
      onChange: setExpectedLunchEnd,
    },
    {
      key: 'end',
      label: t.schedule.configuration.expectedEndLabel,
      sublabel: t.schedule.expectedTimes.endSublabel,
      value: expectedEndTime,
      onChange: setExpectedEndTime,
    },
  ];

  const computedDailyValid =
    computedDailyMinutes !== null &&
    computedDailyMinutes >= MIN_DAILY_MINUTES &&
    computedDailyMinutes <= MAX_SCHEDULE_MINUTES;
  const computedDailyBadgeClass = computedDailyValid
    ? 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300'
    : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300';
  const computedDailyBadgeText =
    computedDailyMinutes !== null
      ? interpolate(t.schedule.expectedTimes.computedTargetLabel, {
          duration: formatDuration(computedDailyMinutes),
          minutes: computedDailyMinutes,
        })
      : t.schedule.expectedTimes.computedTargetInvalid;

  return (
    <div className="flex h-[calc(100dvh-6rem)] min-h-[420px] flex-col overflow-hidden md:h-[calc(100vh-2.5rem)]">
      <div className="shrink-0 pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {t.schedule.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.schedule.subtitle}</p>
      </div>

      <form
        onSubmit={handleSaveSchedule}
        noValidate
        autoComplete="off"
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-1 pb-4">
          <Card>
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              <CardTitle>{t.schedule.expectedTimes.title}</CardTitle>
            </div>

            <span
              aria-live="polite"
              className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold tabular-nums ${computedDailyBadgeClass}`}
            >
              {computedDailyBadgeText}
            </span>
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              {expectedTimeFields.map(field => (
                <div
                  key={field.key}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800/80 dark:bg-obsidian-950/60"
                >
                  <TimeInput
                    label={field.label}
                    required
                    timeFormat={timeFormat}
                    value={field.value}
                    onChange={field.onChange}
                    helperText={field.sublabel}
                  />
                </div>
              ))}
            </div>

            <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3 dark:border-slate-800/80">
              <Input
                label={t.schedule.configuration.minLunchMinutesLabel}
                type="number"
                min={0}
                max={MAX_SCHEDULE_MINUTES}
                required
                value={minLunchMinutes}
                onChange={e => {
                  setMinLunchMinutes(e.target.value);
                  clearFieldError('minLunchMinutes');
                }}
                error={fieldErrors.minLunchMinutes}
                helperText={t.schedule.configuration.minLunchMinutesHelper}
              />
              <Input
                label={t.schedule.configuration.minOvertimeMinutesLabel}
                type="number"
                min={0}
                max={MAX_TOLERANCE_MINUTES}
                required
                value={minOvertimeMinutes}
                onChange={e => {
                  setMinOvertimeMinutes(e.target.value);
                  clearFieldError('minOvertimeMinutes');
                }}
                error={fieldErrors.minOvertimeMinutes}
                helperText={t.schedule.configuration.minOvertimeMinutesHelper}
              />
              <Input
                label={t.schedule.configuration.minOwedMinutesLabel}
                type="number"
                min={0}
                max={MAX_TOLERANCE_MINUTES}
                required
                value={minOwedMinutes}
                onChange={e => {
                  setMinOwedMinutes(e.target.value);
                  clearFieldError('minOwedMinutes');
                }}
                error={fieldErrors.minOwedMinutes}
                helperText={t.schedule.configuration.minOwedMinutesHelper}
              />
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-5 lg:grid-cols-2 lg:items-stretch">
          <Card className="flex flex-col">
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle>{t.schedule.configuration.title}</CardTitle>
              <span className={`text-xs font-medium ${workingDaysCaptionClass}`}>
                {workingDaysCaption}
              </span>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col justify-center space-y-2.5">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {t.schedule.configuration.workingDaysLabel}{' '}
                <span className="text-rose-600 dark:text-rose-400" aria-hidden="true">
                  *
                </span>
              </span>
              <div className="flex flex-wrap gap-2">
                {weekdays.map(day => {
                  const selected = workingDays.includes(day.value);
                  const dayButtonClass = selected
                    ? 'border-sky-600 bg-sky-600 text-white shadow-xs dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-obsidian-800 dark:text-slate-300 dark:hover:bg-slate-700';

                  return (
                    <button
                      key={day.value}
                      type="button"
                      onClick={() => toggleWorkingDay(day.value)}
                      aria-pressed={selected}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${dayButtonClass}`}
                    >
                      {day.label}
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          <Card className="flex flex-col">
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                <CardTitle>{t.schedule.displayPreferences.title}</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="grid flex-1 gap-4 sm:grid-cols-2">
              <Select
                label={t.schedule.displayPreferences.timeFormatLabel}
                options={timeFormatOptions}
                value={timeFormat}
                onChange={e => setTimeFormat(e.target.value as TimeFormat)}
                helperText={t.schedule.displayPreferences.instantApplyNote}
              />
              <Select
                label={t.schedule.configuration.timezoneLabel}
                required
                options={timezoneOptions}
                value={timezone}
                onChange={e => setTimezone(e.target.value)}
              />
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader className="flex flex-row items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-600 dark:bg-sky-500/20 dark:text-sky-300">
              <Coffee className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <CardTitle>{t.schedule.snackBreak.title}</CardTitle>
              <CardDescription>{t.schedule.snackBreak.description}</CardDescription>
            </div>
          </CardHeader>

          <CardContent className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
            <div className="flex flex-col gap-1.5">
              <span
                id={snackModeLabelId}
                className="text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                {t.schedule.snackBreak.modeLabel}{' '}
                <span className="text-rose-600 dark:text-rose-400" aria-hidden="true">
                  *
                </span>
              </span>

              <div
                role="radiogroup"
                aria-labelledby={snackModeLabelId}
                className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-1 sm:grid-cols-2 dark:border-slate-800 dark:bg-obsidian-950/60"
              >
                {SNACK_MODE_ORDER.map((mode, index) => {
                  const selected = snackBreakMode === mode;
                  const optionText = t.schedule.snackBreak.modes[mode];
                  const buttonClass = selected
                    ? 'border-sky-500/40 bg-white text-sky-900 shadow-xs dark:border-sky-500/50 dark:bg-sky-500/15 dark:text-sky-200'
                    : 'border-transparent text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-obsidian-800 dark:hover:text-slate-200';

                  return (
                    <button
                      key={mode}
                      ref={element => {
                        snackRadioRefs.current[mode] = element;
                      }}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      tabIndex={selected ? 0 : -1}
                      onClick={() => setSnackBreakMode(mode)}
                      onKeyDown={event => handleSnackModeKeyDown(event, index)}
                      className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${buttonClass}`}
                    >
                      <span className="text-xs font-semibold">{optionText.label}</span>
                      <span className="mt-0.5 text-[11px] opacity-80">{optionText.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <Input
              label={t.schedule.snackBreak.minutesLabel}
              type="number"
              min={0}
              max={MAX_SNACK_BREAK_MINUTES}
              required
              value={snackBreakMinutes}
              onChange={e => {
                setSnackBreakMinutes(e.target.value);
                clearFieldError('snackBreakMinutes');
              }}
              error={fieldErrors.snackBreakMinutes}
              helperText={t.schedule.snackBreak.minutesHelper}
            />
          </CardContent>
        </Card>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-200/90 bg-slate-50/95 pt-2.5 pb-0 backdrop-blur-sm dark:border-slate-800/80 dark:bg-obsidian-950/95">
          <Button type="button" variant="secondary" size="sm" disabled={saving} onClick={handleCancel}>
            {t.schedule.configuration.cancelButton}
          </Button>
          <Button type="submit" variant="primary" size="sm" loading={saving}>
            {t.schedule.configuration.saveButton}
          </Button>
        </div>
      </form>
    </div>
  );
}
