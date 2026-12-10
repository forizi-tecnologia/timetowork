import { Clock, Coffee, Lock, LogOut, Play, Unlock } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Button, ConfirmDialog, Input, Modal, TimeInput } from '@/components/ui';
import { DailySummaryCard } from '@/components/work/DailySummaryCard';
import { TimeOffBar } from '@/components/work/TimeOffBar';
import { WorkdayCard } from '@/components/work/WorkdayCard';
import { useLoading } from '@/hooks/useLoading';
import { useNotification } from '@/hooks/useNotification';
import { usePreferences } from '@/hooks/usePreferences';
import { extractApiErrorMessage } from '@/services/apiClient';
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
  formatDisplayTime,
  formatDuration,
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

interface TrackingStep {
  key: WorkEventKey;
  label: string;
  icon: typeof Play;
}

const TRACKING_STEPS: TrackingStep[] = [
  { key: 'start', label: 'Start', icon: Play },
  { key: 'lunch', label: 'Lunch', icon: Coffee },
  { key: 'return', label: 'Return', icon: Clock },
  { key: 'end', label: 'End', icon: LogOut },
];

const STEP_LABELS: Record<WorkEventKey, string> = {
  start: 'Start',
  lunch: 'Lunch',
  return: 'Return',
  end: 'End',
};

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

function formatAffectedSteps(keys: WorkEventKey[], includeTimeOff: boolean): string {
  const labels = keys.map(key => STEP_LABELS[key]);

  if (includeTimeOff) labels.push('Time Off entries');

  if (labels.length === 1) return labels[0];

  if (labels.length === 2) return `${labels[0]} and ${labels[1]}`;

  return `${labels.slice(0, -1).join(', ')}, and ${labels[labels.length - 1]}`;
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
  const todayDate = useMemo(() => getTodayWorkDate(), []);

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
      showLoading('Loading time tracking...');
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
          'Unable to load work session.',
          extractApiErrorMessage(error, 'Verify the API server is running.'),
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
      return `Active since ${formatDisplayTime(activeTimeOffStart, timeFormat)}`;

    if (timeOffs.length === 0) return 'No time off recorded';

    const label = timeOffs.length === 1 ? '1 entry' : `${timeOffs.length} entries`;
    return `${label} · ${formatDuration(totalTimeOffMinutes)}`;
  }, [activeTimeOffStart, timeFormat, timeOffs.length, totalTimeOffMinutes]);

  const clearConfirmMessage = useMemo(() => {
    if (!pendingClearStep) return '';

    const affected = getEventsToClear(events, pendingClearStep);
    const subsequent = affected.slice(1);
    const clearsTimeOff =
      pendingClearStep === 'start' && (timeOffs.length > 0 || activeTimeOffStart !== null);
    const cascadeList = formatAffectedSteps(subsequent, clearsTimeOff);
    return `Clearing ${STEP_LABELS[pendingClearStep]} will also delete ${cascadeList}. Do you want to continue?`;
  }, [activeTimeOffStart, events, pendingClearStep, timeOffs.length]);

  async function handleRecordStepNow(stepKey: WorkEventKey): Promise<void> {
    if (submitting || locked) return;

    const now = getCurrentTimeHHMM();
    const candidate: WorkDayEvents = { ...events, [stepKey]: now };
    const validationError = validateWorkEvents(candidate, minLunchMinutes);

    if (validationError) {
      notification.warning('Invalid time sequence.', validationError);
      return;
    }

    setSubmitting(true);
    try {
      const updated = await sessionService.upsertByDate(selectedDate, {
        [STEP_PAYLOAD_FIELD[stepKey]]: localHHMMToIso(selectedDate, now),
      });
      applySessionDto(updated);
      await refreshBalance();
      notification.success('Time entry saved.');
    } catch (error) {
      notification.error(
        'Unable to save time entry.',
        extractApiErrorMessage(error, 'Please try again.'),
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

    const stepLabel = STEP_LABELS[editingStep];

    if (!manualStepTime.trim()) {
      setStepError(`${stepLabel} time is required.`);
      return;
    }

    const candidate: WorkDayEvents = { ...events, [editingStep]: manualStepTime };
    const validationError = validateWorkEvents(candidate, minLunchMinutes);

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
      notification.success('Time entry saved.');
    } catch (error) {
      setStepError(extractApiErrorMessage(error, 'Unable to save time entry.'));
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
      notification.success('Time entry cleared.');
    } catch (error) {
      notification.error(
        'Unable to clear time entry.',
        extractApiErrorMessage(error, 'Please try again.'),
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
          'Workday not started.',
          'Register your workday start time before starting time off.',
        );
        return;
      }

      const now = getCurrentTimeHHMM();
      setActiveTimeOffStart(now);
      notification.info('Time off started.', `Started at ${formatDisplayTime(now, timeFormat)}.`);
      return;
    }

    const now = getCurrentTimeHHMM();
    const validationError = validateTimeOffEntry(
      { start: activeTimeOffStart, end: now },
      events,
      timeOffs,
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
      notification.success('Time off saved.');
    } catch (error) {
      notification.error(
        'Unable to save time off.',
        extractApiErrorMessage(error, 'Please try again.'),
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
    );

    if (validationError) {
      setTimeOffError(validationError);
      return;
    }

    if (timeOffReasonInput.trim().length > TIME_OFF_REASON_MAX_LENGTH) {
      setTimeOffError(`Time off reason must be at most ${TIME_OFF_REASON_MAX_LENGTH} characters.`);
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
      notification.success('Time off saved.');
    } catch (error) {
      setTimeOffError(extractApiErrorMessage(error, 'Unable to save time off.'));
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
    );

    if (validationError) {
      setEditTimeOffError(validationError);
      return;
    }

    if (editTimeOffReason.trim().length > TIME_OFF_REASON_MAX_LENGTH) {
      setEditTimeOffError(
        `Time off reason must be at most ${TIME_OFF_REASON_MAX_LENGTH} characters.`,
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
      notification.success('Time off updated.');
    } catch (error) {
      setEditTimeOffError(extractApiErrorMessage(error, 'Unable to update time off.'));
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
      notification.success('Time off removed.');
    } catch (error) {
      notification.error(
        'Unable to remove time off.',
        extractApiErrorMessage(error, 'Please try again.'),
      );
    } finally {
      setSubmitting(false);
    }
  }

  const pageHeading = viewingToday ? 'Time Tracking' : 'Workday Log';
  const showLockToggle = !viewingToday;
  const lockButtonVariant = locked ? 'secondary' : 'primary';
  const lockButtonAriaLabel = locked ? 'Unlock day for editing' : 'Lock day';
  const lockButtonLabel = locked ? 'Unlock' : 'Lock';
  const LockIcon = locked ? Lock : Unlock;
  const expectedFinishLabel = formatDisplayTime(expectedFinish, timeFormat);

  const editingStepLabel = editingStep ? STEP_LABELS[editingStep] : 'Time';
  const modalActionPrefix = editingStep && events[editingStep] === null ? 'Set' : 'Edit';
  const modalTitle = `${modalActionPrefix} ${editingStepLabel} time`;
  const clearModalTitle = `Clear ${pendingClearStep ? STEP_LABELS[pendingClearStep] : ''} time`;
  const editTimeOffDurationLabel =
    editTimeOffDurationMinutes !== null ? formatDuration(editTimeOffDurationMinutes) : '--';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {pageHeading}
          </h1>

          <input
            type="date"
            autoComplete="off"
            aria-label="Select work date"
            value={selectedDate}
            onChange={e => handleDateChange(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 shadow-2xs transition-colors focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30 dark:border-slate-700 dark:bg-obsidian-900 dark:text-slate-100 dark:focus:border-sky-400"
          />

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

        <div className="inline-flex items-center gap-2 self-start rounded-full border border-slate-200 bg-white px-4 py-1.5 text-sm shadow-2xs sm:self-auto dark:border-slate-800 dark:bg-obsidian-900">
          <span className="text-slate-500 dark:text-slate-400">Expected finish:</span>
          <span className="font-semibold tabular-nums text-slate-900 dark:text-sky-400">
            {expectedFinishLabel}
          </span>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {TRACKING_STEPS.map(step => (
          <WorkdayCard
            key={step.key}
            label={step.label}
            icon={step.icon}
            recordedValue={events[step.key]}
            timeFormat={timeFormat}
            disabled={submitting || locked}
            onRecordNow={() => void handleRecordStepNow(step.key)}
            onEdit={() => handleOpenStepModal(step.key)}
            onClear={() => handleRequestClearStep(step.key)}
          />
        ))}
      </div>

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

      <DailySummaryCard
        daily={dailySummary}
        selectedDate={selectedDate}
        balance={balance}
      />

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
            label={`${editingStepLabel} time`}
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
        title="Edit Time Off"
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
              label="Start time"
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
              label="End time"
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
                Duration
              </span>
              <div className="flex h-[38px] min-w-[72px] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-sm font-semibold tabular-nums text-slate-700 dark:border-slate-700/80 dark:bg-obsidian-950/70 dark:text-sky-400">
                {editTimeOffDurationLabel}
              </div>
            </div>
          </div>

          <Input
            label="Reason"
            type="text"
            maxLength={TIME_OFF_REASON_MAX_LENGTH}
            placeholder="Optional note (max 100 chars)"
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
        confirmLabel="Clear timers"
        cancelLabel="Cancel"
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
