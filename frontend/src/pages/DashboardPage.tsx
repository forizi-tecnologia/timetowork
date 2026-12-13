import { Calendar, Clock, Coffee, Lock, LogOut, Play, Unlock } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Button, ConfirmDialog, Input, Modal, TimeInput } from '@/components/ui';
import { DailySummaryCard } from '@/components/work/DailySummaryCard';
import { LiveTimerCard } from '@/components/work/LiveTimerCard';
import { MonthlySummaryCard } from '@/components/work/MonthlySummaryCard';
import { TimeOffBar } from '@/components/work/TimeOffBar';
import { WorkTimelineCard, type TimelineStepMeta } from '@/components/work/WorkTimelineCard';
import { useI18n } from '@/hooks/useI18n';
import { useLoading } from '@/hooks/useLoading';
import { useNotification } from '@/hooks/useNotification';
import { usePreferences } from '@/hooks/usePreferences';
import { interpolate, type TranslationSchema } from '@/locales';
import { scheduleService } from '@/services/scheduleService';
import { sessionService } from '@/services/sessionService';
import type { WorkBalanceDto, WorkScheduleDto, WorkSessionDto } from '@/types/work';
import {
  DEFAULT_EXPECTED_DAILY_MINUTES,
  DEFAULT_MIN_LUNCH_MINUTES,
  DEFAULT_TOLERANCE_MINUTES,
  DEFAULT_WORKING_DAYS,
  TIME_OFF_REASON_MAX_LENGTH,
  calculateDailySummary,
  calculateExpectedFinish,
  calculateLiveWorkProgress,
  formatDisplayTime,
  formatDuration,
  formatLongWorkDate,
  formatWorkDateDDMMYYYY,
  getCurrentTimeHHMM,
  getEventsToClear,
  getTodayWorkDate,
  isoToLocalHHMM,
  localHHMMToIso,
  toMinutes,
  validateTimeOffEntry,
  validateWorkEvents,
  type LocalTimeOffEntry,
  type WorkDayEvents,
  type WorkEventKey,
} from '@/utils/timeTracking';

const TRACKING_STEP_META: TimelineStepMeta[] = [
  { key: 'start', icon: Play },
  { key: 'lunch', icon: Coffee },
  { key: 'return', icon: Clock },
  { key: 'end', icon: LogOut },
];

const LIVE_TICK_INTERVAL_MS = 30_000;

const STEP_PAYLOAD_FIELD: Record<WorkEventKey, 'startTime' | 'lunchTime' | 'returnTime' | 'endTime'> = {
  start: 'startTime',
  lunch: 'lunchTime',
  return: 'returnTime',
  end: 'endTime',
};

const EMPTY_EVENTS: WorkDayEvents = {
  start: null,
  lunch: null,
  return: null,
  end: null,
};

function computeIntervalMinutes(start: string, end: string): number | null {
  if (!start || !end) return null;

  const startMin = toMinutes(start);
  const endMin = toMinutes(end);

  if (startMin === -1 || endMin === -1 || endMin <= startMin) return null;

  return endMin - startMin;
}

function formatAffectedSteps(
  keys: WorkEventKey[],
  includeTimeOff: boolean,
  dashboardDict: TranslationSchema['dashboard'],
): string {
  const labels = keys.map(key => dashboardDict.steps[key]);

  if (includeTimeOff) labels.push(dashboardDict.clearDialog.timeOffEntriesLabel);

  if (labels.length === 1) return labels[0];

  if (labels.length === 2)
    return `${labels[0]} ${dashboardDict.clearDialog.andConnector} ${labels[1]}`;

  return `${labels.slice(0, -1).join(', ')}, ${dashboardDict.clearDialog.andConnector} ${labels[labels.length - 1]}`;
}

function mapDtoToEvents(dto: WorkSessionDto): WorkDayEvents {
  return {
    start: isoToLocalHHMM(dto.startTime),
    lunch: isoToLocalHHMM(dto.lunchTime),
    return: isoToLocalHHMM(dto.returnTime),
    end: isoToLocalHHMM(dto.endTime),
  };
}

function mapDtoToTimeOffs(dto: WorkSessionDto): LocalTimeOffEntry[] {
  return dto.timeOffs.map(entry => ({
    id: entry.id,
    start: isoToLocalHHMM(entry.startTime) ?? '',
    end: isoToLocalHHMM(entry.endTime) ?? '',
    reason: entry.reason ?? undefined,
  }));
}

export function DashboardPage() {
  const notification = useNotification();
  const { showLoading, hideLoading } = useLoading();
  const { timeFormat } = usePreferences();
  const { locale, t, translateApiError } = useI18n();
  const i18nRef = useRef({ t, translateApiError });
  const todayDate = useMemo(() => getTodayWorkDate(), []);
  const [nowHHMM, setNowHHMM] = useState(() => getCurrentTimeHHMM());

  useEffect(() => {
    i18nRef.current = { t, translateApiError };
  }, [t, translateApiError]);

  const [selectedDate, setSelectedDate] = useState(todayDate);
  const [unlocked, setUnlocked] = useState(false);

  const [schedule, setSchedule] = useState<WorkScheduleDto | null>(null);
  const [balance, setBalance] = useState<WorkBalanceDto | null>(null);
  const [events, setEvents] = useState<WorkDayEvents>(EMPTY_EVENTS);
  const [timeOffs, setTimeOffs] = useState<LocalTimeOffEntry[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [editingStep, setEditingStep] = useState<WorkEventKey | null>(null);
  const [manualStepTime, setManualStepTime] = useState('');
  const [stepError, setStepError] = useState('');
  const [pendingClearStep, setPendingClearStep] = useState<WorkEventKey | null>(null);

  const [activeTimeOffStart, setActiveTimeOffStart] = useState<string | null>(null);
  const [timeOffExpanded, setTimeOffExpanded] = useState(false);
  const [timeOffStartInput, setTimeOffStartInput] = useState('');
  const [timeOffEndInput, setTimeOffEndInput] = useState('');
  const [timeOffReasonInput, setTimeOffReasonInput] = useState('');
  const [timeOffError, setTimeOffError] = useState('');

  const [editingTimeOffId, setEditingTimeOffId] = useState<string | null>(null);
  const [editTimeOffStart, setEditTimeOffStart] = useState('');
  const [editTimeOffEnd, setEditTimeOffEnd] = useState('');
  const [editTimeOffReason, setEditTimeOffReason] = useState('');
  const [editTimeOffError, setEditTimeOffError] = useState('');

  const viewingToday = selectedDate === todayDate;
  const locked = !viewingToday && !unlocked;
  const selectedMonth = selectedDate.slice(0, 7);
  const minLunchMinutes = schedule?.minLunchMinutes ?? DEFAULT_MIN_LUNCH_MINUTES;
  const expectedDailyMinutes = schedule?.expectedDailyMinutes ?? DEFAULT_EXPECTED_DAILY_MINUTES;
  const workingDays = schedule?.workingDays ?? DEFAULT_WORKING_DAYS;
  const minOvertimeMinutes = schedule?.minOvertimeMinutes ?? DEFAULT_TOLERANCE_MINUTES;
  const minOwedMinutes = schedule?.minOwedMinutes ?? DEFAULT_TOLERANCE_MINUTES;

  useEffect(() => {
    if (!viewingToday || events.end !== null) return;

    setNowHHMM(getCurrentTimeHHMM());

    const timerId = window.setInterval(() => {
      setNowHHMM(getCurrentTimeHHMM());
    }, LIVE_TICK_INTERVAL_MS);

    return () => {
      window.clearInterval(timerId);
    };
  }, [viewingToday, events.end]);

  const applySessionDto = useCallback((dto: WorkSessionDto) => {
    setEvents(mapDtoToEvents(dto));
    setTimeOffs(mapDtoToTimeOffs(dto));
  }, []);

  const refreshBalance = useCallback(async () => {
    try {
      const nextBalance = await sessionService.getBalance(selectedMonth);
      setBalance(nextBalance);
    } catch {
      // keep existing balance if background refresh fails
    }
  }, [selectedMonth]);

  useEffect(() => {
    let active = true;

    async function loadInitial() {
      const { t: dict, translateApiError: translateError } = i18nRef.current;
      showLoading(dict.dashboard.loadingMessage);
      try {
        const [sessionDto, scheduleDto, balanceDto] = await Promise.all([
          sessionService.getByDate(selectedDate),
          scheduleService.getSchedule(),
          sessionService.getBalance(selectedMonth),
        ]);

        if (!active) return;

        applySessionDto(sessionDto);
        setSchedule(scheduleDto);
        setBalance(balanceDto);
      } catch (error) {
        if (!active) return;

        notification.error(
          dict.dashboard.loadErrorTitle,
          translateError(error, dict.dashboard.loadErrorFallback),
        );
      } finally {
        if (active) hideLoading();
      }
    }

    void loadInitial();
    return () => {
      active = false;
    };
  }, [selectedDate, selectedMonth, showLoading, hideLoading, applySessionDto, notification]);

  function handleDateChange(nextDate: string): void {
    if (!nextDate || nextDate === selectedDate) return;

    setSelectedDate(nextDate);
    setUnlocked(false);
    setActiveTimeOffStart(null);
    setTimeOffError('');
    setEditingStep(null);
    setEditingTimeOffId(null);
    setPendingClearStep(null);
  }

  const expectedFinish = useMemo(
    () => calculateExpectedFinish(events, timeOffs, expectedDailyMinutes, minLunchMinutes),
    [events, timeOffs, expectedDailyMinutes, minLunchMinutes],
  );

  const dailySummary = useMemo(
    () =>
      calculateDailySummary(events, timeOffs, selectedDate, {
        expectedDailyMinutes,
        workingDays,
        minOvertimeMinutes,
        minOwedMinutes,
      }),
    [events, timeOffs, selectedDate, expectedDailyMinutes, workingDays, minOvertimeMinutes, minOwedMinutes],
  );

  const liveProgress = useMemo(
    () =>
      calculateLiveWorkProgress(events, timeOffs, selectedDate, {
        nowHHMM,
        today: viewingToday,
        expectedDailyMinutes,
        activeTimeOffStart,
        summary: dailySummary,
      }),
    [
      events,
      timeOffs,
      selectedDate,
      nowHHMM,
      viewingToday,
      expectedDailyMinutes,
      activeTimeOffStart,
      dailySummary,
    ],
  );

  const totalTimeOffMinutes = useMemo(() => {
    let total = 0;

    for (const entry of timeOffs) {
      const diff = toMinutes(entry.end) - toMinutes(entry.start);

      if (diff > 0) total += diff;
    }

    return total;
  }, [timeOffs]);

  const draftTimeOffMinutes = useMemo(
    () => computeIntervalMinutes(timeOffStartInput, timeOffEndInput),
    [timeOffStartInput, timeOffEndInput],
  );

  const editTimeOffDurationMinutes = useMemo(
    () => computeIntervalMinutes(editTimeOffStart, editTimeOffEnd),
    [editTimeOffStart, editTimeOffEnd],
  );

  const timeOffSummary = useMemo(() => {
    if (activeTimeOffStart)
      return interpolate(t.dashboard.timeOff.activeSince, {
        time: formatDisplayTime(activeTimeOffStart, timeFormat),
      });

    if (timeOffs.length === 0) return t.dashboard.timeOff.noneRecorded;

    const label =
      timeOffs.length === 1
        ? t.dashboard.timeOff.oneEntry
        : interpolate(t.dashboard.timeOff.manyEntries, { count: timeOffs.length });
    return `${label} · ${formatDuration(totalTimeOffMinutes)}`;
  }, [activeTimeOffStart, t, timeFormat, timeOffs.length, totalTimeOffMinutes]);

  const clearConfirmMessage = useMemo(() => {
    if (!pendingClearStep) return '';

    const affected = getEventsToClear(events, pendingClearStep);
    const subsequent = affected.slice(1);
    const clearsTimeOff =
      pendingClearStep === 'start' && (timeOffs.length > 0 || activeTimeOffStart !== null);
    const cascadeList = formatAffectedSteps(subsequent, clearsTimeOff, t.dashboard);
    return interpolate(t.dashboard.clearDialog.message, {
      step: t.dashboard.steps[pendingClearStep],
      cascade: cascadeList,
    });
  }, [activeTimeOffStart, events, pendingClearStep, t.dashboard, timeOffs.length]);

  async function handleRecordStepNow(stepKey: WorkEventKey): Promise<void> {
    if (submitting || locked) return;

    const now = getCurrentTimeHHMM();
    const candidate: WorkDayEvents = { ...events, [stepKey]: now };
    const validationError = validateWorkEvents(
      candidate,
      minLunchMinutes,
      t.dashboard.validation,
      t.dashboard.steps,
    );

    if (validationError) {
      notification.warning(t.dashboard.notifications.invalidSequenceTitle, validationError);
      return;
    }

    setSubmitting(true);
    try {
      const updated = await sessionService.upsertByDate(selectedDate, {
        [STEP_PAYLOAD_FIELD[stepKey]]: localHHMMToIso(selectedDate, now),
      });
      applySessionDto(updated);
      await refreshBalance();
      notification.success(t.dashboard.notifications.timeEntrySaved);
    } catch (error) {
      notification.error(
        t.dashboard.notifications.timeEntrySaveErrorTitle,
        translateApiError(error, t.dashboard.notifications.genericRetry),
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleOpenStepModal(stepKey: WorkEventKey): void {
    if (locked) return;

    setEditingStep(stepKey);
    setManualStepTime(events[stepKey] ?? '');
    setStepError('');
  }

  function handleCloseStepModal(): void {
    setEditingStep(null);
    setManualStepTime('');
    setStepError('');
  }

  async function handleSaveManualStep(event: FormEvent): Promise<void> {
    event.preventDefault();

    if (!editingStep || submitting || locked) return;

    const stepLabel = t.dashboard.steps[editingStep];

    if (!manualStepTime.trim()) {
      setStepError(interpolate(t.dashboard.stepModal.requiredError, { step: stepLabel }));
      return;
    }

    const candidate: WorkDayEvents = { ...events, [editingStep]: manualStepTime };
    const validationError = validateWorkEvents(
      candidate,
      minLunchMinutes,
      t.dashboard.validation,
      t.dashboard.steps,
    );

    if (validationError) {
      setStepError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const updated = await sessionService.upsertByDate(selectedDate, {
        [STEP_PAYLOAD_FIELD[editingStep]]: localHHMMToIso(selectedDate, manualStepTime),
      });
      applySessionDto(updated);
      await refreshBalance();
      handleCloseStepModal();
      notification.success(t.dashboard.notifications.timeEntrySaved);
    } catch (error) {
      setStepError(translateApiError(error, t.dashboard.stepModal.saveErrorFallback));
    } finally {
      setSubmitting(false);
    }
  }

  async function executeClearStep(stepKey: WorkEventKey): Promise<void> {
    if (submitting || locked) return;

    setSubmitting(true);
    try {
      const updated = await sessionService.clearEventCascade(selectedDate, stepKey);
      applySessionDto(updated);

      if (stepKey === 'start') setActiveTimeOffStart(null);

      setPendingClearStep(null);
      await refreshBalance();
      notification.success(t.dashboard.notifications.timeEntryCleared);
    } catch (error) {
      notification.error(
        t.dashboard.notifications.timeEntryClearErrorTitle,
        translateApiError(error, t.dashboard.notifications.genericRetry),
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleRequestClearStep(stepKey: WorkEventKey): void {
    if (locked) return;

    const affected = getEventsToClear(events, stepKey);
    const hasCascade =
      affected.length > 1 ||
      (stepKey === 'start' && (timeOffs.length > 0 || activeTimeOffStart !== null));

    if (hasCascade) {
      setPendingClearStep(stepKey);
      return;
    }

    void executeClearStep(stepKey);
  }

  async function handleToggleTimeOffTimer(): Promise<void> {
    if (submitting || locked) return;

    if (!activeTimeOffStart) {
      if (!events.start) {
        notification.warning(
          t.dashboard.notifications.workdayNotStartedTitle,
          t.dashboard.notifications.workdayNotStartedMessage,
        );
        return;
      }

      const now = getCurrentTimeHHMM();
      setActiveTimeOffStart(now);
      notification.info(
        t.dashboard.notifications.timeOffStartedTitle,
        interpolate(t.dashboard.notifications.timeOffStartedMessage, {
          time: formatDisplayTime(now, timeFormat),
        }),
      );
      return;
    }

    const now = getCurrentTimeHHMM();
    const validationError = validateTimeOffEntry(
      { start: activeTimeOffStart, end: now },
      events,
      timeOffs,
      t.dashboard.validation,
    );

    if (validationError) {
      setTimeOffExpanded(true);
      setTimeOffStartInput(activeTimeOffStart);
      setTimeOffEndInput(now);
      setTimeOffError(validationError);
      setActiveTimeOffStart(null);
      return;
    }

    setSubmitting(true);
    try {
      const created = await sessionService.addTimeOff(selectedDate, {
        startTime: localHHMMToIso(selectedDate, activeTimeOffStart),
        endTime: localHHMMToIso(selectedDate, now),
      });
      setTimeOffs(prev => [
        ...prev,
        {
          id: created.id,
          start: isoToLocalHHMM(created.startTime) ?? activeTimeOffStart,
          end: isoToLocalHHMM(created.endTime) ?? now,
          reason: created.reason ?? undefined,
        },
      ]);
      setActiveTimeOffStart(null);
      await refreshBalance();
      notification.success(t.dashboard.notifications.timeOffSaved);
    } catch (error) {
      notification.error(
        t.dashboard.notifications.timeOffSaveErrorTitle,
        translateApiError(error, t.dashboard.notifications.genericRetry),
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddManualTimeOff(event: FormEvent): Promise<void> {
    event.preventDefault();

    if (submitting || locked) return;

    const validationError = validateTimeOffEntry(
      { start: timeOffStartInput, end: timeOffEndInput },
      events,
      timeOffs,
      t.dashboard.validation,
    );

    if (validationError) {
      setTimeOffError(validationError);
      return;
    }

    if (timeOffReasonInput.trim().length > TIME_OFF_REASON_MAX_LENGTH) {
      setTimeOffError(
        interpolate(t.dashboard.timeOff.reasonMaxLengthError, { max: TIME_OFF_REASON_MAX_LENGTH }),
      );
      return;
    }

    setSubmitting(true);
    try {
      const created = await sessionService.addTimeOff(selectedDate, {
        startTime: localHHMMToIso(selectedDate, timeOffStartInput),
        endTime: localHHMMToIso(selectedDate, timeOffEndInput),
        reason: timeOffReasonInput.trim() || undefined,
      });

      setTimeOffs(prev => [
        ...prev,
        {
          id: created.id,
          start: isoToLocalHHMM(created.startTime) ?? timeOffStartInput,
          end: isoToLocalHHMM(created.endTime) ?? timeOffEndInput,
          reason: created.reason ?? undefined,
        },
      ]);
      setTimeOffStartInput('');
      setTimeOffEndInput('');
      setTimeOffReasonInput('');
      setTimeOffError('');
      await refreshBalance();
      notification.success(t.dashboard.notifications.timeOffSaved);
    } catch (error) {
      setTimeOffError(translateApiError(error, t.dashboard.timeOff.saveErrorFallback));
    } finally {
      setSubmitting(false);
    }
  }

  function handleOpenEditTimeOff(entry: LocalTimeOffEntry): void {
    if (locked) return;

    setEditingTimeOffId(entry.id);
    setEditTimeOffStart(entry.start);
    setEditTimeOffEnd(entry.end);
    setEditTimeOffReason(entry.reason ?? '');
    setEditTimeOffError('');
  }

  function handleCloseEditTimeOff(): void {
    setEditingTimeOffId(null);
    setEditTimeOffStart('');
    setEditTimeOffEnd('');
    setEditTimeOffReason('');
    setEditTimeOffError('');
  }

  async function handleSaveEditTimeOff(event: FormEvent): Promise<void> {
    event.preventDefault();

    if (!editingTimeOffId || submitting || locked) return;

    const otherEntries = timeOffs.filter(entry => entry.id !== editingTimeOffId);
    const validationError = validateTimeOffEntry(
      { start: editTimeOffStart, end: editTimeOffEnd },
      events,
      otherEntries,
      t.dashboard.validation,
    );

    if (validationError) {
      setEditTimeOffError(validationError);
      return;
    }

    if (editTimeOffReason.trim().length > TIME_OFF_REASON_MAX_LENGTH) {
      setEditTimeOffError(
        interpolate(t.dashboard.timeOff.reasonMaxLengthError, { max: TIME_OFF_REASON_MAX_LENGTH }),
      );
      return;
    }

    setSubmitting(true);
    try {
      const updated = await sessionService.updateTimeOff(editingTimeOffId, {
        startTime: localHHMMToIso(selectedDate, editTimeOffStart),
        endTime: localHHMMToIso(selectedDate, editTimeOffEnd),
        reason: editTimeOffReason.trim() || undefined,
      });

      setTimeOffs(prev =>
        prev.map(item =>
          item.id === editingTimeOffId
            ? {
                id: updated.id,
                start: isoToLocalHHMM(updated.startTime) ?? editTimeOffStart,
                end: isoToLocalHHMM(updated.endTime) ?? editTimeOffEnd,
                reason: updated.reason ?? undefined,
              }
            : item,
        ),
      );
      handleCloseEditTimeOff();
      await refreshBalance();
      notification.success(t.dashboard.notifications.timeOffUpdated);
    } catch (error) {
      setEditTimeOffError(translateApiError(error, t.dashboard.timeOff.updateErrorFallback));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemoveTimeOff(id: string): Promise<void> {
    if (submitting || locked) return;

    setSubmitting(true);
    try {
      await sessionService.removeTimeOff(id);
      setTimeOffs(prev => prev.filter(entry => entry.id !== id));
      await refreshBalance();
      notification.success(t.dashboard.notifications.timeOffRemoved);
    } catch (error) {
      notification.error(
        t.dashboard.notifications.timeOffRemoveErrorTitle,
        translateApiError(error, t.dashboard.notifications.genericRetry),
      );
    } finally {
      setSubmitting(false);
    }
  }

  const pageHeading = viewingToday ? t.dashboard.headingToday : t.dashboard.headingHistory;
  const formattedWorkDate = useMemo(
    () => formatLongWorkDate(selectedDate, locale),
    [selectedDate, locale],
  );
  const showLockToggle = !viewingToday;
  const lockButtonVariant = locked ? 'secondary' : 'primary';
  const lockButtonAriaLabel = locked ? t.dashboard.unlockAriaLabel : t.dashboard.lockAriaLabel;
  const lockButtonLabel = locked ? t.dashboard.unlockLabel : t.dashboard.lockLabel;
  const LockIcon = locked ? Lock : Unlock;
  const expectedFinishLabel = formatDisplayTime(expectedFinish, timeFormat);
  const formattedDateInputLabel = formatWorkDateDDMMYYYY(selectedDate);
  const expectedFinishSpotlightClass = expectedFinish
    ? 'border-sky-300 bg-sky-50/90 shadow-sm dark:border-sky-500/55 dark:bg-sky-500/12 dark:shadow-[0_0_24px_-6px_rgba(14,165,233,0.45)]'
    : 'border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-obsidian-900';
  const expectedFinishValueClass = expectedFinish
    ? 'text-sky-600 dark:text-sky-300'
    : 'text-slate-400 dark:text-slate-500';

  const editingStepLabel = editingStep ? t.dashboard.steps[editingStep] : '';
  const modalTitle = editingStep
    ? interpolate(
        events[editingStep] === null ? t.dashboard.stepModal.setTitle : t.dashboard.stepModal.editTitle,
        { step: editingStepLabel },
      )
    : '';
  const clearModalTitle = pendingClearStep
    ? interpolate(t.dashboard.clearDialog.title, { step: t.dashboard.steps[pendingClearStep] })
    : '';
  const editTimeOffDurationLabel =
    editTimeOffDurationMinutes !== null ? formatDuration(editTimeOffDurationMinutes) : '--';

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {pageHeading}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">{formattedWorkDate}</p>
          </div>

          <div className="relative inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 shadow-2xs transition-colors focus-within:border-sky-500 focus-within:ring-2 focus-within:ring-sky-500/30 dark:border-slate-700 dark:bg-obsidian-900 dark:text-slate-100 dark:focus-within:border-sky-400">
            <span className="tabular-nums">{formattedDateInputLabel}</span>
            <Calendar className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            <input
              type="date"
              autoComplete="off"
              aria-label={t.dashboard.selectDateLabel}
              value={selectedDate}
              onChange={e => handleDateChange(e.target.value)}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:cursor-pointer"
            />
          </div>

          {showLockToggle && (
            <Button
              variant={lockButtonVariant}
              size="sm"
              onClick={() => setUnlocked(prev => !prev)}
              aria-pressed={!locked}
              aria-label={lockButtonAriaLabel}
            >
              <LockIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lockButtonLabel}</span>
            </Button>
          )}
        </div>

        <div
          className={`flex items-center gap-3 self-start rounded-2xl border px-4 py-2 sm:self-auto ${expectedFinishSpotlightClass}`}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-600 dark:bg-sky-500/20 dark:text-sky-300">
            <Clock className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="flex flex-col">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t.dashboard.expectedFinishLabel}
            </span>
            <span className={`text-2xl font-extrabold leading-tight tabular-nums ${expectedFinishValueClass}`}>
              {expectedFinishLabel}
            </span>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <LiveTimerCard
          workedMinutes={liveProgress.workedMinutes}
          expectedDailyMinutes={expectedDailyMinutes}
          progressPercent={liveProgress.progressPercent}
          phase={liveProgress.phase}
          nextStep={liveProgress.nextStep}
          locked={locked}
          submitting={submitting}
          onQuickPunch={step => void handleRecordStepNow(step)}
          onOpenManual={handleOpenStepModal}
        />

        <WorkTimelineCard
          steps={TRACKING_STEP_META}
          events={events}
          nextStep={liveProgress.nextStep}
          timeFormat={timeFormat}
          disabled={submitting || locked}
          onRecordNow={step => void handleRecordStepNow(step)}
          onEdit={handleOpenStepModal}
          onClear={handleRequestClearStep}
        />
      </div>

      <DailySummaryCard daily={dailySummary} liveProgress={liveProgress} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <TimeOffBar
          entries={timeOffs}
          summary={timeOffSummary}
          activeTimer={activeTimeOffStart !== null}
          expanded={timeOffExpanded}
          locked={locked}
          submitting={submitting}
          timeFormat={timeFormat}
          startInput={timeOffStartInput}
          endInput={timeOffEndInput}
          reasonInput={timeOffReasonInput}
          draftDurationMinutes={draftTimeOffMinutes}
          errorMessage={timeOffError}
          onToggleTimer={() => void handleToggleTimeOffTimer()}
          onToggleExpand={() => setTimeOffExpanded(prev => !prev)}
          onStartInputChange={next => {
            setTimeOffStartInput(next);
            setTimeOffError('');
          }}
          onEndInputChange={next => {
            setTimeOffEndInput(next);
            setTimeOffError('');
          }}
          onReasonInputChange={setTimeOffReasonInput}
          onSubmitManual={e => void handleAddManualTimeOff(e)}
          onEditEntry={handleOpenEditTimeOff}
          onRemoveEntry={id => void handleRemoveTimeOff(id)}
        />

        <MonthlySummaryCard selectedDate={selectedDate} balance={balance} />
      </div>

      <Modal
        open={editingStep !== null}
        title={modalTitle}
        onClose={handleCloseStepModal}
        formId="manual-step-form"
        saving={submitting}
        maxWidthClass="max-w-xs"
      >
        <form
          id="manual-step-form"
          autoComplete="off"
          onSubmit={handleSaveManualStep}
          className="space-y-3"
        >
          <TimeInput
            label={interpolate(t.dashboard.stepModal.inputLabel, { step: editingStepLabel })}
            required
            hideLabel
            autoFocus
            centered
            timeFormat={timeFormat}
            value={manualStepTime}
            onChange={next => {
              setManualStepTime(next);
              setStepError('');
            }}
            error={stepError}
          />
        </form>
      </Modal>

      <Modal
        open={editingTimeOffId !== null}
        title={t.dashboard.timeOff.editModalTitle}
        onClose={handleCloseEditTimeOff}
        formId="edit-time-off-form"
        saving={submitting}
        maxWidthClass="max-w-md"
      >
        <form
          id="edit-time-off-form"
          autoComplete="off"
          onSubmit={handleSaveEditTimeOff}
          className="space-y-4"
        >
          <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-3">
            <TimeInput
              label={t.dashboard.timeOff.startTimeLabel}
              required
              autoFocus
              timeFormat={timeFormat}
              value={editTimeOffStart}
              onChange={next => {
                setEditTimeOffStart(next);
                setEditTimeOffError('');
              }}
            />
            <TimeInput
              label={t.dashboard.timeOff.endTimeLabel}
              required
              timeFormat={timeFormat}
              value={editTimeOffEnd}
              onChange={next => {
                setEditTimeOffEnd(next);
                setEditTimeOffError('');
              }}
            />
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {t.dashboard.timeOff.durationLabel}
              </span>
              <div className="flex h-[38px] min-w-[72px] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-sm font-semibold tabular-nums text-slate-700 dark:border-slate-700/80 dark:bg-obsidian-950/70 dark:text-sky-400">
                {editTimeOffDurationLabel}
              </div>
            </div>
          </div>

          <Input
            label={t.dashboard.timeOff.reasonLabel}
            type="text"
            autoComplete="off"
            maxLength={TIME_OFF_REASON_MAX_LENGTH}
            placeholder={t.dashboard.timeOff.reasonPlaceholder}
            value={editTimeOffReason}
            onChange={e => setEditTimeOffReason(e.target.value)}
          />

          {editTimeOffError && (
            <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {editTimeOffError}
            </p>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={pendingClearStep !== null}
        title={clearModalTitle}
        message={clearConfirmMessage}
        confirmLabel={t.common.clearTimers}
        cancelLabel={t.common.cancel}
        confirmVariant="danger"
        loading={submitting}
        onConfirm={() => {
          if (pendingClearStep) void executeClearStep(pendingClearStep);
        }}
        onCancel={() => setPendingClearStep(null)}
      />
    </div>
  );
}
