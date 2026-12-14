import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '@/hooks/useI18n';
import type { SupportedLocale } from '@/types/auth';
import { formatWorkDateDDMMYYYY, getTodayWorkDate } from '@/utils/timeTracking';

export interface DatePickerProps {
  value: string;
  onChange: (date: string) => void;
  ariaLabel: string;
  workingDays?: number[];
  disabled?: boolean;
  defaultOpen?: boolean;
  className?: string;
}

interface CalendarCell {
  isoDate: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isoWeekday: number;
}

const TOTAL_GRID_CELLS = 42;
const MONTHS_PER_YEAR = 12;
const SUNDAY_ISO_DAY = 7;

function parseYearMonth(isoDate: string, fallbackIso: string): { year: number; month: number } {
  const source = /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? isoDate : fallbackIso;
  const [year, month] = source.split('-').map(Number);
  return { year, month: month - 1 };
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const normalized = new Date(Date.UTC(year, monthIndex, day));
  const y = normalized.getUTCFullYear();
  const m = String(normalized.getUTCMonth() + 1).padStart(2, '0');
  const d = String(normalized.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getIsoWeekdayFromUtcDate(date: Date): number {
  const day = date.getUTCDay();
  return day === 0 ? SUNDAY_ISO_DAY : day;
}

function buildCalendarGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstDay = new Date(Date.UTC(year, monthIndex, 1));
  const leadingOffset = firstDay.getUTCDay();
  const cells: CalendarCell[] = [];

  for (let i = 0; i < TOTAL_GRID_CELLS; i++) {
    const cellDate = new Date(Date.UTC(year, monthIndex, 1 - leadingOffset + i));
    const cellYear = cellDate.getUTCFullYear();
    const cellMonth = cellDate.getUTCMonth();
    const cellDay = cellDate.getUTCDate();

    cells.push({
      isoDate: toIsoDate(cellYear, cellMonth, cellDay),
      dayNumber: cellDay,
      inCurrentMonth: cellYear === year && cellMonth === monthIndex,
      isoWeekday: getIsoWeekdayFromUtcDate(cellDate),
    });
  }

  return cells;
}

function formatMonthYearTitle(year: number, monthIndex: number, locale: SupportedLocale): string {
  const formatted = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, monthIndex, 1)));

  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function getShortMonthNames(locale: SupportedLocale): string[] {
  const formatter = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' });
  const names: string[] = [];

  for (let m = 0; m < MONTHS_PER_YEAR; m++) {
    const raw = formatter.format(new Date(Date.UTC(2026, m, 1))).replace(/\.$/, '');
    names.push(raw.charAt(0).toUpperCase() + raw.slice(1));
  }

  return names;
}

export function DatePicker({
  value,
  onChange,
  ariaLabel,
  workingDays,
  disabled = false,
  defaultOpen = false,
  className = '',
}: DatePickerProps) {
  const { locale, t } = useI18n();
  const todayIso = useMemo(() => getTodayWorkDate(), []);
  const initialView = useMemo(() => parseYearMonth(value, todayIso), [value, todayIso]);

  const [open, setOpen] = useState(defaultOpen);
  const [monthMode, setMonthMode] = useState(false);
  const [viewYear, setViewYear] = useState(initialView.year);
  const [viewMonth, setViewMonth] = useState(initialView.month);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const parsed = parseYearMonth(value, todayIso);
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
  }, [value, todayIso]);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: MouseEvent): void {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setMonthMode(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        setOpen(false);
        setMonthMode(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const calendarCells = useMemo(
    () => buildCalendarGrid(viewYear, viewMonth),
    [viewYear, viewMonth],
  );
  const monthNames = useMemo(() => getShortMonthNames(locale), [locale]);
  const monthYearTitle = useMemo(
    () => formatMonthYearTitle(viewYear, viewMonth, locale),
    [viewYear, viewMonth, locale],
  );

  const weekdayLabels = useMemo(
    () => [
      t.schedule.configuration.weekdays.sun,
      t.schedule.configuration.weekdays.mon,
      t.schedule.configuration.weekdays.tue,
      t.schedule.configuration.weekdays.wed,
      t.schedule.configuration.weekdays.thu,
      t.schedule.configuration.weekdays.fri,
      t.schedule.configuration.weekdays.sat,
    ],
    [t],
  );

  const formattedDisplay = formatWorkDateDDMMYYYY(value || todayIso);

  function handleToggleOpen(): void {
    if (disabled) return;

    if (!open) {
      const parsed = parseYearMonth(value, todayIso);
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
      setMonthMode(false);
    }

    setOpen(prev => !prev);
  }

  function handlePrevStep(): void {
    if (monthMode) {
      setViewYear(prev => prev - 1);
      return;
    }

    if (viewMonth === 0) {
      setViewYear(prev => prev - 1);
      setViewMonth(MONTHS_PER_YEAR - 1);
      return;
    }

    setViewMonth(prev => prev - 1);
  }

  function handleNextStep(): void {
    if (monthMode) {
      setViewYear(prev => prev + 1);
      return;
    }

    if (viewMonth === MONTHS_PER_YEAR - 1) {
      setViewYear(prev => prev + 1);
      setViewMonth(0);
      return;
    }

    setViewMonth(prev => prev + 1);
  }

  function handleSelectDate(isoDate: string): void {
    onChange(isoDate);
    setOpen(false);
    setMonthMode(false);
  }

  function handleSelectToday(): void {
    handleSelectDate(getTodayWorkDate());
  }

  const prevLabel = monthMode ? t.common.previousYear : t.common.previousMonth;
  const nextLabel = monthMode ? t.common.nextYear : t.common.nextMonth;
  const chevronRotationClass = open ? 'rotate-180' : '';

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={handleToggleOpen}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="inline-flex items-center gap-2 rounded-xl border border-slate-200/90 bg-white px-3.5 py-2 text-sm font-semibold tabular-nums text-slate-800 shadow-2xs transition-colors hover:border-sky-300 hover:bg-slate-50/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700/90 dark:bg-obsidian-900 dark:text-slate-100 dark:hover:border-sky-500/50 dark:hover:bg-obsidian-800"
      >
        <Calendar className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
        <span>{formattedDisplay}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-150 ${chevronRotationClass}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={ariaLabel}
          className="absolute top-full left-0 z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xl sm:w-80 dark:border-slate-700/80 dark:bg-obsidian-900 dark:shadow-2xl dark:shadow-black/60"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handlePrevStep}
              aria-label={prevLabel}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-300 dark:hover:bg-obsidian-800 dark:hover:text-slate-100"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setMonthMode(prev => !prev)}
              aria-label={t.common.selectMonthYear}
              className="rounded-lg px-2.5 py-1 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-100 dark:hover:bg-obsidian-800"
            >
              {monthMode ? viewYear : monthYearTitle}
            </button>

            <button
              type="button"
              onClick={handleNextStep}
              aria-label={nextLabel}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-300 dark:hover:bg-obsidian-800 dark:hover:text-slate-100"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {monthMode ? (
            <div className="grid grid-cols-3 gap-1.5 py-1">
              {monthNames.map((name, index) => {
                const activeMonth = index === viewMonth;
                const monthButtonClass = activeMonth
                  ? 'bg-sky-600 font-semibold text-white dark:bg-sky-500 dark:text-obsidian-950'
                  : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-obsidian-800';

                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => {
                      setViewMonth(index);
                      setMonthMode(false);
                    }}
                    className={`rounded-xl py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${monthButtonClass}`}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              <div className="mb-1.5 grid grid-cols-7 gap-1 text-center">
                {weekdayLabels.map(label => (
                  <span
                    key={label}
                    className="py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500"
                  >
                    {label}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {calendarCells.map(cell => {
                  const selected = cell.isoDate === value;
                  const currentToday = cell.isoDate === todayIso;
                  const nonWorking =
                    workingDays !== undefined && !workingDays.includes(cell.isoWeekday);

                  let cellClass =
                    'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-obsidian-800';

                  if (!cell.inCurrentMonth)
                    cellClass =
                      'text-slate-300 hover:bg-slate-100/70 dark:text-slate-600 dark:hover:bg-obsidian-800/60';
                  else if (nonWorking)
                    cellClass =
                      'text-slate-400 hover:bg-slate-100 dark:text-slate-500 dark:hover:bg-obsidian-800';

                  if (currentToday && !selected)
                    cellClass += ' ring-1 ring-sky-500/60 font-semibold text-sky-600 dark:text-sky-300';

                  if (selected)
                    cellClass =
                      'bg-sky-600 font-bold text-white shadow-xs dark:bg-sky-500 dark:text-obsidian-950 dark:shadow-[0_0_12px_rgba(56,189,248,0.45)]';

                  return (
                    <button
                      key={cell.isoDate}
                      type="button"
                      onClick={() => handleSelectDate(cell.isoDate)}
                      aria-label={formatWorkDateDDMMYYYY(cell.isoDate)}
                      aria-pressed={selected}
                      className={`relative flex h-9 w-full items-center justify-center rounded-xl text-xs tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${cellClass}`}
                    >
                      <span>{cell.dayNumber}</span>
                      {currentToday && !selected && (
                        <span
                          aria-hidden="true"
                          className="absolute bottom-1 h-1 w-1 rounded-full bg-sky-500 dark:bg-sky-400"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 dark:border-slate-800">
            <span className="text-xs font-medium tabular-nums text-slate-400 dark:text-slate-500">
              {formattedDisplay}
            </span>

            <button
              type="button"
              onClick={handleSelectToday}
              className="rounded-lg px-2.5 py-1 text-xs font-semibold text-sky-600 transition-colors hover:bg-sky-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-sky-400 dark:hover:bg-sky-500/15"
            >
              {t.common.today}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
