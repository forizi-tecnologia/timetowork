import {
  Calendar,
  CheckCircle2,
  Clock,
  Coffee,
  LogIn,
  LogOut,
  Play,
  ShieldCheck,
  Sparkles,
  Timer,
} from 'lucide-react';
import { useState } from 'react';
import { Card, CardContent } from '@/components/ui';
import { useI18n } from '@/hooks/useI18n';
import { usePreferences, type TimeFormat } from '@/hooks/usePreferences';

type WeekdayKey = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';

interface WeekdayPill {
  key: WeekdayKey;
  active: boolean;
}

const WEEKDAY_PILLS: WeekdayPill[] = [
  { key: 'sun', active: false },
  { key: 'mon', active: true },
  { key: 'tue', active: true },
  { key: 'wed', active: true },
  { key: 'thu', active: true },
  { key: 'fri', active: true },
  { key: 'sat', active: false },
];

const RING_RADIUS = 44;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const RING_DASH_OFFSET = RING_CIRCUMFERENCE * 0.125;

const TIMELINE_VALUES: Record<
  TimeFormat,
  { start: string; lunch: string; return: string; expectedFinish: string; timeOffRange: string }
> = {
  '24h': {
    start: '09:00',
    lunch: '13:00',
    return: '14:00',
    expectedFinish: '18:15',
    timeOffRange: '15:00 – 15:15',
  },
  '12h': {
    start: '09:00 AM',
    lunch: '01:00 PM',
    return: '02:00 PM',
    expectedFinish: '06:15 PM',
    timeOffRange: '03:00 PM – 03:15 PM',
  },
};

export function LandingMockups() {
  const { t } = useI18n();
  const { timeFormat } = usePreferences();
  const [previewFormat, setPreviewFormat] = useState<TimeFormat>(timeFormat);

  const times = TIMELINE_VALUES[previewFormat];
  const togglePreviewFormat = () => {
    setPreviewFormat(prev => (prev === '24h' ? '12h' : '24h'));
  };

  const timelineSteps = [
    {
      label: t.landing.mockups.timeline.startLabel,
      value: times.start,
      icon: Play,
      completed: true,
    },
    {
      label: t.landing.mockups.timeline.lunchLabel,
      value: times.lunch,
      icon: Coffee,
      completed: true,
    },
    {
      label: t.landing.mockups.timeline.returnLabel,
      value: times.return,
      icon: LogIn,
      completed: true,
    },
    {
      label: t.landing.mockups.timeline.endLabel,
      value: t.landing.mockups.timeline.pendingValue,
      icon: LogOut,
      completed: false,
    },
  ];

  const summaryItems = [
    { label: t.landing.mockups.summary.morningLabel, value: '04h 00m', tone: 'text-slate-900 dark:text-slate-100' },
    { label: t.landing.mockups.summary.lunchLabel, value: '01h 00m', tone: 'text-slate-900 dark:text-slate-100' },
    { label: t.landing.mockups.summary.afternoonLabel, value: '04h 15m', tone: 'text-slate-900 dark:text-slate-100' },
    { label: t.landing.mockups.summary.snackLabel, value: '15m', tone: 'text-sky-600 dark:text-sky-400' },
    { label: t.landing.mockups.summary.timeOffLabel, value: '15m', tone: 'text-amber-600 dark:text-amber-400' },
    { label: t.landing.mockups.summary.workedLabel, value: '08h 00m', tone: 'text-sky-600 dark:text-sky-400' },
    { label: t.landing.mockups.summary.extraLabel, value: '0m', tone: 'text-slate-400 dark:text-slate-500' },
    { label: t.landing.mockups.summary.owedLabel, value: '0m', tone: 'text-slate-400 dark:text-slate-500' },
  ];

  const scheduleRules = [
    { label: t.landing.mockups.schedule.workdayLabel, value: t.landing.mockups.schedule.workdayValue },
    { label: t.landing.mockups.schedule.minLunchLabel, value: t.landing.mockups.schedule.minLunchValue },
    { label: t.landing.mockups.schedule.snackRuleLabel, value: t.landing.mockups.schedule.snackRuleValue },
    { label: t.landing.mockups.schedule.toleranceLabel, value: t.landing.mockups.schedule.toleranceValue },
  ];

  return (
    <section aria-labelledby="landing-mockups-title" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
      <div className="mx-auto max-w-2xl text-center">
        <h2
          id="landing-mockups-title"
          className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-100"
        >
          {t.landing.mockups.sectionTitle}
        </h2>
        <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
          {t.landing.mockups.sectionSubtitle}
        </p>
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <Card className="lg:col-span-2 overflow-hidden border-slate-200/90 bg-white/95 dark:border-slate-800 dark:bg-obsidian-900/95">
          <CardContent className="p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {t.landing.mockups.timeline.title}
                </h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {t.landing.mockups.timeline.description}
                </p>
              </div>

              <button
                type="button"
                onClick={togglePreviewFormat}
                aria-label={
                  previewFormat === '24h' ? t.common.switchTo12hFormat : t.common.switchTo24hFormat
                }
                className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 sm:self-auto dark:border-slate-700 dark:bg-obsidian-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Clock className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                <span>{previewFormat}</span>
              </button>
            </div>

            <div className="mt-5 grid gap-4 lg:grid-cols-12">
              <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 lg:col-span-4 dark:border-slate-800 dark:bg-obsidian-950/70">
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <Clock className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                    <span>{t.landing.mockups.timeline.timerTitle}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-700 dark:text-sky-300">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    <span>{t.landing.mockups.timeline.autoEndBadge}</span>
                  </span>
                </div>

                <div className="relative flex h-28 w-28 items-center justify-center">
                  <svg viewBox="0 0 108 108" className="h-full w-full -rotate-90" aria-hidden="true">
                    <circle
                      cx="54"
                      cy="54"
                      r={RING_RADIUS}
                      fill="none"
                      strokeWidth="9"
                      className="stroke-slate-200 dark:stroke-obsidian-800"
                    />
                    <circle
                      cx="54"
                      cy="54"
                      r={RING_RADIUS}
                      fill="none"
                      strokeWidth="9"
                      strokeLinecap="round"
                      strokeDasharray={RING_CIRCUMFERENCE}
                      strokeDashoffset={RING_DASH_OFFSET}
                      className="stroke-sky-500 dark:stroke-sky-400"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      07h 00m
                    </span>
                    <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      {t.landing.mockups.timeline.targetLabel}
                    </span>
                  </div>
                </div>

                <span className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white dark:bg-sky-500 dark:text-slate-950">
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.landing.mockups.timeline.quickPunchLabel}</span>
                </span>
              </div>

              <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/80 p-4 lg:col-span-8 dark:border-slate-800 dark:bg-obsidian-950/70">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400">
                      <Clock className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {t.landing.mockups.timeline.workdayLabel}
                    </span>
                  </div>

                  <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                    <span>{t.landing.mockups.timeline.expectedFinishLabel}</span>
                    <strong className="font-mono text-sm font-semibold tabular-nums">
                      {times.expectedFinish}
                    </strong>
                  </div>
                </div>

                <div className="relative mt-5">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-3.5 right-[12%] left-[12%] hidden h-0.5 bg-slate-200 sm:block dark:bg-slate-800"
                  >
                    <div className="h-full w-3/4 bg-sky-500 dark:bg-sky-400" />
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {timelineSteps.map((step, index) => {
                      const Icon = step.icon;
                      const current = !step.completed && index === timelineSteps.length - 1;
                      const nodeClass = step.completed
                        ? 'border-sky-500 bg-sky-500 text-white dark:border-sky-400 dark:bg-sky-400 dark:text-obsidian-950'
                        : current
                          ? 'border-sky-500 bg-white text-sky-600 ring-4 ring-sky-500/20 dark:border-sky-400 dark:bg-obsidian-900 dark:text-sky-300'
                          : 'border-slate-300 bg-white text-slate-400 dark:border-slate-700 dark:bg-obsidian-900';
                      const cardTone = current
                        ? 'border-sky-400 bg-sky-50/40 dark:border-sky-500/60 dark:bg-sky-500/10'
                        : step.completed
                          ? 'border-sky-200 bg-white dark:border-sky-500/30 dark:bg-obsidian-900'
                          : 'border-dashed border-slate-300 bg-white/60 dark:border-slate-700 dark:bg-obsidian-900/50';

                      return (
                        <div key={step.label} className="flex flex-col items-center gap-2.5">
                          <span
                            aria-hidden="true"
                            className={`relative z-10 hidden h-7 w-7 items-center justify-center rounded-full border-2 sm:inline-flex ${nodeClass}`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </span>

                          <div
                            className={`flex w-full flex-col justify-between rounded-xl border p-3 shadow-2xs ${cardTone}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                {step.label}
                              </span>
                              {step.completed ? (
                                <CheckCircle2
                                  className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Icon className="h-3.5 w-3.5 text-sky-500" aria-hidden="true" />
                              )}
                            </div>
                            <span
                              className={`mt-2.5 font-mono text-base font-semibold tabular-nums ${
                                step.completed
                                  ? 'text-slate-900 dark:text-slate-100'
                                  : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              {step.value}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200/90 bg-white/95 dark:border-slate-800 dark:bg-obsidian-900/95">
          <CardContent className="flex h-full flex-col gap-5 p-5 sm:p-6">
            <div>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {t.landing.mockups.summary.title}
              </h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {t.landing.mockups.summary.description}
              </p>
            </div>

            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-sky-200/80 bg-sky-50/70 p-3.5 dark:border-sky-500/25 dark:bg-sky-500/10">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Coffee className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {t.landing.mockups.summary.snackTitle}
                      </span>
                    </div>
                  </div>
                  <p className="mt-2 inline-flex rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-medium text-sky-800 dark:bg-sky-500/20 dark:text-sky-300">
                    {t.landing.mockups.summary.snackBadge}
                  </p>
                </div>

                <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-3.5 dark:border-amber-500/25 dark:bg-amber-500/10">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Timer className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {t.landing.mockups.summary.timeOffTitle}
                      </span>
                    </div>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                      {t.landing.mockups.summary.timeOffBadge}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/80 px-2.5 py-1.5 text-xs dark:bg-obsidian-900/80">
                    <span className="font-mono font-medium tabular-nums text-slate-700 dark:text-slate-200">
                      {times.timeOffRange}
                    </span>
                    <span className="text-slate-600 dark:text-slate-400">
                      {t.landing.mockups.summary.timeOffReason}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-obsidian-950/70">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {t.landing.mockups.summary.daySummaryTitle}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.landing.mockups.summary.monthlyBalanceTitle}</span>
                    <span aria-hidden="true">·</span>
                    <span>{t.landing.mockups.summary.monthlyDays}</span>
                    <span aria-hidden="true">·</span>
                    <strong className="font-mono tabular-nums">
                      {t.landing.mockups.summary.monthlyExtraValue}
                    </strong>
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {summaryItems.map(item => (
                    <div
                      key={item.label}
                      className="rounded-lg border border-slate-200/80 bg-white px-3 py-2 dark:border-slate-800 dark:bg-obsidian-900"
                    >
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {item.label}
                      </p>
                      <p className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${item.tone}`}>
                        {item.value}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200/90 bg-white/95 dark:border-slate-800 dark:bg-obsidian-900/95">
          <CardContent className="flex h-full flex-col gap-5 p-5 sm:p-6">
            <div>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {t.landing.mockups.schedule.title}
              </h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {t.landing.mockups.schedule.description}
              </p>
            </div>

            <div className="flex flex-1 flex-col justify-center">
              <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-obsidian-950/70">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-200/80 bg-white px-3 py-2 dark:border-sky-500/25 dark:bg-obsidian-900">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t.landing.mockups.schedule.expectedShiftLabel}
                  </span>
                  <span className="font-mono text-xs font-semibold tabular-nums text-sky-700 dark:text-sky-300">
                    {t.landing.mockups.schedule.expectedShiftValue}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {scheduleRules.map(rule => (
                    <div
                      key={rule.label}
                      className="rounded-lg border border-slate-200/80 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-obsidian-900"
                    >
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {rule.label}
                      </p>
                      <p className="mt-1 font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {rule.value}
                      </p>
                    </div>
                  ))}
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {t.landing.mockups.schedule.workingDaysLabel}
                    </span>
                  </div>

                  <div className="mt-2.5 grid grid-cols-7 gap-1.5">
                    {WEEKDAY_PILLS.map(day => {
                      const pillClass = day.active
                        ? 'border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300'
                        : 'border-slate-200 bg-white text-slate-400 dark:border-slate-800 dark:bg-obsidian-900 dark:text-slate-500';

                      return (
                        <span
                          key={day.key}
                          className={`inline-flex items-center justify-center rounded-lg border py-2 text-xs font-semibold ${pillClass}`}
                        >
                          {t.schedule.configuration.weekdays[day.key]}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
