import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import type { TimeFormat } from '@/hooks/usePreferences';

export interface TimeInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  timeFormat: TimeFormat;
  required?: boolean;
  disabled?: boolean;
  hideLabel?: boolean;
  autoFocus?: boolean;
  centered?: boolean;
  error?: string;
  helperText?: string;
  id?: string;
}

type Period = 'AM' | 'PM';

interface ParsedDraft {
  hour: string;
  minute: string;
  period: Period;
}

const PERIOD_OPTIONS: readonly Period[] = ['AM', 'PM'];
const HHMM_FORMAT_REGEX = /^\d{2}:\d{2}$/;
const NOON_HOUR = 12;
const MAX_HOUR_24 = 23;
const MIN_HOUR_12 = 1;
const MAX_MINUTE = 59;
const EMPTY_DRAFT: ParsedDraft = { hour: '', minute: '', period: 'AM' };

const HOUR_RANGE_BY_FORMAT: Record<TimeFormat, { min: number; max: number }> = {
  '24h': { min: 0, max: MAX_HOUR_24 },
  '12h': { min: MIN_HOUR_12, max: NOON_HOUR },
};

const HOUR_PLACEHOLDER_BY_FORMAT: Record<TimeFormat, string> = {
  '24h': 'HH',
  '12h': 'hh',
};

function normalizeHourForFormat(
  rawHour: string,
  currentPeriod: Period,
  timeFormat: TimeFormat,
): { hour: string; period: Period } | null {
  const num = Number(rawHour);

  if (Number.isNaN(num)) return null;

  if (timeFormat === '24h') {
    if (num < 0 || num > MAX_HOUR_24) return null;

    return { hour: String(num).padStart(2, '0'), period: currentPeriod };
  }

  if (num === 0) return { hour: String(NOON_HOUR), period: 'AM' };

  if (num >= MIN_HOUR_12 && num <= NOON_HOUR)
    return { hour: String(num).padStart(2, '0'), period: currentPeriod };

  if (num > NOON_HOUR && num <= MAX_HOUR_24)
    return { hour: String(num - NOON_HOUR).padStart(2, '0'), period: 'PM' };

  return null;
}

function parseValueToDraft(value: string, timeFormat: TimeFormat): ParsedDraft {
  if (!value || !HHMM_FORMAT_REGEX.test(value)) return EMPTY_DRAFT;

  const [rawH, rawM] = value.split(':');
  const h24 = Number(rawH);
  const m = Number(rawM);

  if (Number.isNaN(h24) || Number.isNaN(m) || h24 < 0 || h24 > MAX_HOUR_24 || m < 0 || m > MAX_MINUTE)
    return EMPTY_DRAFT;

  const period: Period = h24 >= NOON_HOUR ? 'PM' : 'AM';
  const minute = String(m).padStart(2, '0');

  if (timeFormat === '24h')
    return {
      hour: String(h24).padStart(2, '0'),
      minute,
      period,
    };

  const h12 = h24 % NOON_HOUR === 0 ? NOON_HOUR : h24 % NOON_HOUR;

  return {
    hour: String(h12).padStart(2, '0'),
    minute,
    period,
  };
}

function compose24HourValue(
  hourStr: string,
  minuteStr: string,
  period: Period,
  timeFormat: TimeFormat,
): string | null {
  if (hourStr.length === 0 || minuteStr.length === 0) return null;

  const h = Number(hourStr);
  const m = Number(minuteStr);

  if (Number.isNaN(h) || Number.isNaN(m) || m < 0 || m > MAX_MINUTE) return null;

  const { min, max } = HOUR_RANGE_BY_FORMAT[timeFormat];

  if (h < min || h > max) return null;

  if (timeFormat === '24h')
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

  let h24 = h % NOON_HOUR;

  if (period === 'PM') h24 += NOON_HOUR;

  return `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function TimeInput({
  label,
  value,
  onChange,
  timeFormat,
  required = false,
  disabled = false,
  hideLabel = false,
  autoFocus = false,
  centered = false,
  error,
  helperText,
  id,
}: TimeInputProps) {
  const generatedId = useId();
  const baseId = id ?? generatedId;
  const hourInputRef = useRef<HTMLInputElement>(null);
  const minuteInputRef = useRef<HTMLInputElement>(null);
  const pointerFocusingRef = useRef(false);
  const suppressNextMouseUpRef = useRef(false);
  const clearedLocallyRef = useRef(false);

  const [draft, setDraft] = useState<ParsedDraft>(() => parseValueToDraft(value, timeFormat));
  const draftRef = useRef<ParsedDraft>(draft);

  useEffect(() => {
    if (!value && clearedLocallyRef.current) {
      clearedLocallyRef.current = false;
      return;
    }

    clearedLocallyRef.current = false;

    const currentComposed = compose24HourValue(
      draftRef.current.hour,
      draftRef.current.minute,
      draftRef.current.period,
      timeFormat,
    );

    if (value && currentComposed === value) return;

    const synced = parseValueToDraft(value, timeFormat);
    draftRef.current = synced;
    setDraft(synced);
  }, [value, timeFormat]);

  useEffect(() => {
    if (!autoFocus) return;

    const frame = window.requestAnimationFrame(() => {
      if (
        document.activeElement === hourInputRef.current ||
        document.activeElement === minuteInputRef.current
      )
        return;

      hourInputRef.current?.focus();
      hourInputRef.current?.select();
    });

    return () => window.cancelAnimationFrame(frame);
  }, [autoFocus]);

  const errorId = `${baseId}-error`;
  const helperId = `${baseId}-helper`;
  const describedBy = error ? errorId : helperText ? helperId : undefined;
  const showHelper = !error && Boolean(helperText);
  const twelveHourMode = timeFormat === '12h';

  const borderClass = error
    ? 'border-rose-500 focus-within:border-rose-500 focus-within:ring-rose-500/30'
    : 'border-slate-300 focus-within:border-sky-500 focus-within:ring-sky-500/30 dark:border-slate-700 dark:focus-within:border-sky-400';

  function commitDraft(nextDraft: ParsedDraft, allowPartialEmit = false): void {
    draftRef.current = nextDraft;
    setDraft(nextDraft);

    const readyToEmit =
      allowPartialEmit || (nextDraft.hour.length === 2 && nextDraft.minute.length === 2);

    if (readyToEmit) {
      const composed = compose24HourValue(
        nextDraft.hour,
        nextDraft.minute,
        nextDraft.period,
        timeFormat,
      );

      if (composed !== null) {
        clearedLocallyRef.current = false;
        onChange(composed);
        return;
      }
    }

    if ((nextDraft.hour === '' || nextDraft.minute === '') && value !== '') {
      clearedLocallyRef.current = nextDraft.hour !== '' || nextDraft.minute !== '';
      onChange('');
    }
  }

  function handleHourChange(event: ChangeEvent<HTMLInputElement>): void {
    const raw = event.target.value;

    if (raw.includes(':')) {
      const [partH, partM = ''] = raw.split(':');
      const cleanH = partH.replace(/\D/g, '').slice(0, 2);
      const cleanM = partM.replace(/\D/g, '').slice(0, 2);
      commitDraft({ ...draftRef.current, hour: cleanH, minute: cleanM });
      return;
    }

    const digits = raw.replace(/\D/g, '');

    if (digits.length === 3) {
      const nextHour = `0${digits[0]}`;
      const nextMinute = digits.slice(1, 3);
      commitDraft({ ...draftRef.current, hour: nextHour, minute: nextMinute });
      queueMicrotask(() => {
        minuteInputRef.current?.focus();
        minuteInputRef.current?.select();
      });
      return;
    }

    if (digits.length >= 4) {
      const nextHour = digits.slice(0, 2);
      const nextMinute = digits.slice(2, 4);
      commitDraft({ ...draftRef.current, hour: nextHour, minute: nextMinute });
      queueMicrotask(() => {
        minuteInputRef.current?.focus();
        minuteInputRef.current?.select();
      });
      return;
    }

    commitDraft({ ...draftRef.current, hour: digits });

    if (digits.length === 2)
      queueMicrotask(() => {
        minuteInputRef.current?.focus();
        minuteInputRef.current?.select();
      });
  }

  function handleMinuteChange(event: ChangeEvent<HTMLInputElement>): void {
    const prevMinute = draftRef.current.minute;
    const digits = event.target.value.replace(/\D/g, '').slice(0, 2);
    commitDraft({ ...draftRef.current, minute: digits });

    if (prevMinute.length > 0 && digits === '') {
      hourInputRef.current?.focus();
      hourInputRef.current?.select();
    }
  }

  function handleSegmentMouseDown(): void {
    pointerFocusingRef.current = true;
  }

  function handleSegmentFocus(event: FocusEvent<HTMLInputElement>): void {
    const input = event.currentTarget;

    if (input.value.length > 0) {
      input.select();

      if (pointerFocusingRef.current) suppressNextMouseUpRef.current = true;
    }

    pointerFocusingRef.current = false;
  }

  function handleSegmentMouseUp(event: MouseEvent<HTMLInputElement>): void {
    if (!suppressNextMouseUpRef.current) return;

    event.preventDefault();
    suppressNextMouseUpRef.current = false;
  }

  function handleHourBlur(event: FocusEvent<HTMLInputElement>): void {
    pointerFocusingRef.current = false;
    suppressNextMouseUpRef.current = false;
    const current = event.target.value.replace(/\D/g, '').slice(0, 2);

    if (!current) return;

    const normalized = normalizeHourForFormat(current, draftRef.current.period, timeFormat);

    if (!normalized) {
      clearedLocallyRef.current = true;
      if (value !== '') onChange('');
      return;
    }

    commitDraft({ ...draftRef.current, hour: normalized.hour, period: normalized.period }, true);
  }

  function handleMinuteBlur(event: FocusEvent<HTMLInputElement>): void {
    pointerFocusingRef.current = false;
    suppressNextMouseUpRef.current = false;
    const current = event.target.value.replace(/\D/g, '').slice(0, 2);

    if (!current) {
      if (draftRef.current.hour.length > 0 && event.relatedTarget !== hourInputRef.current) {
        const normalized = normalizeHourForFormat(
          draftRef.current.hour,
          draftRef.current.period,
          timeFormat,
        );

        if (!normalized) return;

        commitDraft(
          { ...draftRef.current, hour: normalized.hour, minute: '00', period: normalized.period },
          true,
        );
      }

      return;
    }

    const normalized =
      draftRef.current.hour.length > 0
        ? normalizeHourForFormat(draftRef.current.hour, draftRef.current.period, timeFormat)
        : null;
    const nextHour = normalized ? normalized.hour : draftRef.current.hour;
    const nextPeriod = normalized ? normalized.period : draftRef.current.period;
    const paddedMinute = String(Math.min(MAX_MINUTE, Math.max(0, Number(current)))).padStart(2, '0');
    commitDraft(
      { ...draftRef.current, hour: nextHour, minute: paddedMinute, period: nextPeriod },
      true,
    );
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (
      event.key === 'Backspace' &&
      event.currentTarget === minuteInputRef.current &&
      draftRef.current.minute === ''
    ) {
      event.preventDefault();
      hourInputRef.current?.focus();
      hourInputRef.current?.select();
      return;
    }

    if (event.key !== 'Enter') return;

    const { hour, minute, period } = draftRef.current;

    if (!hour) return;

    if (hour.length === 2 && minute.length === 2) return;

    const normalized = normalizeHourForFormat(hour, period, timeFormat);

    if (!normalized) return;

    const normalizedMinute =
      minute === ''
        ? '00'
        : String(Math.min(MAX_MINUTE, Math.max(0, Number(minute)))).padStart(2, '0');
    const form = event.currentTarget.form;

    if (form) event.preventDefault();

    commitDraft(
      {
        hour: normalized.hour,
        minute: normalizedMinute,
        period: normalized.period,
      },
      true,
    );

    if (form)
      window.setTimeout(() => {
        form.requestSubmit();
      }, 0);
  }

  function handlePeriodSelect(period: Period): void {
    commitDraft({ ...draftRef.current, period }, true);
  }

  const containerAlignmentClass = centered ? 'items-center' : '';
  const boxWidthClass = centered ? 'w-48 justify-center gap-3' : 'w-full justify-between gap-2';

  return (
    <div className={`flex flex-col gap-1.5 ${containerAlignmentClass}`}>
      {!hideLabel && (
        <label htmlFor={baseId} className="text-sm font-medium text-slate-700 dark:text-slate-300">
          {label}
          {required && (
            <span className="ml-1 text-rose-600 dark:text-rose-400" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}

      <div
        className={`flex items-center rounded-lg border bg-white px-3 py-1.5 shadow-xs transition-colors focus-within:ring-2 dark:bg-obsidian-800 ${boxWidthClass} ${borderClass}`}
      >
        <div className="flex items-center gap-1">
          <input
            ref={hourInputRef}
            id={baseId}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder={HOUR_PLACEHOLDER_BY_FORMAT[timeFormat]}
            maxLength={5}
            required={required}
            disabled={disabled}
            aria-label={hideLabel ? label : undefined}
            aria-required={required}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy}
            value={draft.hour}
            onChange={handleHourChange}
            onMouseDown={handleSegmentMouseDown}
            onFocus={handleSegmentFocus}
            onMouseUp={handleSegmentMouseUp}
            onBlur={handleHourBlur}
            onKeyDown={handleKeyDown}
            className="w-9 bg-transparent py-0.5 text-center text-sm font-medium tabular-nums text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed disabled:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          <span className="text-sm font-semibold text-slate-400 dark:text-slate-500">:</span>
          <input
            ref={minuteInputRef}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder="MM"
            maxLength={2}
            disabled={disabled}
            aria-label={`Minutes (${label})`}
            aria-invalid={Boolean(error)}
            value={draft.minute}
            onChange={handleMinuteChange}
            onMouseDown={handleSegmentMouseDown}
            onFocus={handleSegmentFocus}
            onMouseUp={handleSegmentMouseUp}
            onBlur={handleMinuteBlur}
            onKeyDown={handleKeyDown}
            className="w-9 bg-transparent py-0.5 text-center text-sm font-medium tabular-nums text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed disabled:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        </div>

        {twelveHourMode ? (
          <div
            role="group"
            aria-label={`${label} period`}
            className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-obsidian-900"
          >
            {PERIOD_OPTIONS.map(period => {
              const active = draft.period === period;
              const periodButtonClass = active
                ? 'bg-sky-600 text-white shadow-xs dark:bg-sky-500 dark:text-slate-950'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200';

              return (
                <button
                  key={period}
                  type="button"
                  disabled={disabled}
                  onClick={() => handlePeriodSelect(period)}
                  aria-pressed={active}
                  className={`rounded px-2 py-0.5 text-xs font-semibold transition-colors ${periodButtonClass}`}
                >
                  {period}
                </button>
              );
            })}
          </div>
        ) : (
          <span className="text-xs font-medium text-slate-400 dark:text-slate-500">24h</span>
        )}
      </div>

      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}

      {showHelper && (
        <p id={helperId} className="text-xs text-slate-500 dark:text-slate-400">
          {helperText}
        </p>
      )}
    </div>
  );
}
