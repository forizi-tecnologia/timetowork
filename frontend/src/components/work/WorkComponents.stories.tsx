import type { Meta, StoryObj } from '@storybook/react-vite';
import { Clock, Coffee, LogOut, Play } from 'lucide-react';
import { useState } from 'react';
import { AutoEndBanner } from './AutoEndBanner';
import { DailySummaryCard } from './DailySummaryCard';
import { LiveTimerCard } from './LiveTimerCard';
import { MonthlySummaryCard } from './MonthlySummaryCard';
import { SnackBreakModal } from './SnackBreakModal';
import { TimeOffBar } from './TimeOffBar';
import { WorkTimelineCard, type TimelineStepMeta } from './WorkTimelineCard';

const meta: Meta = {
  title: 'Work/Domain Cards',
  tags: ['autodocs'],
};

export default meta;

type Story = StoryObj;

const TIMELINE_STEPS: TimelineStepMeta[] = [
  { key: 'start', icon: Play },
  { key: 'lunch', icon: Coffee },
  { key: 'return', icon: Clock },
  { key: 'end', icon: LogOut },
];

export const TimerAndTimeline: Story = {
  render: () => (
    <div className="grid max-w-6xl gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
      <LiveTimerCard
        workedMinutes={312}
        expectedDailyMinutes={480}
        progressPercent={65}
        phase="working_afternoon"
        nextStep="end"
        scheduledTime="17:00"
        timeFormat="24h"
        locked={false}
        submitting={false}
        onQuickPunch={() => undefined}
        onRecordScheduled={() => undefined}
        onOpenManual={() => undefined}
      />

      <WorkTimelineCard
        steps={TIMELINE_STEPS}
        events={{ start: '08:00', lunch: '12:00', return: '13:00', end: null }}
        scheduledTimes={{ start: '08:00', lunch: '12:00', return: '13:00', end: '17:00' }}
        nextStep="end"
        timeFormat="24h"
        disabled={false}
        onRecordNow={() => undefined}
        onRecordScheduled={() => undefined}
        onEdit={() => undefined}
        onClear={() => undefined}
      />
    </div>
  ),
};

export const TimelineScheduledStates: Story = {
  render: () => (
    <div className="grid max-w-6xl gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
      <LiveTimerCard
        workedMinutes={240}
        expectedDailyMinutes={480}
        progressPercent={50}
        phase="on_lunch"
        nextStep="return"
        scheduledTime="13:31"
        timeFormat="24h"
        locked={false}
        submitting={false}
        onQuickPunch={() => undefined}
        onRecordScheduled={() => undefined}
        onOpenManual={() => undefined}
      />

      <WorkTimelineCard
        steps={TIMELINE_STEPS}
        events={{ start: '08:00', lunch: '12:31', return: null, end: null }}
        scheduledTimes={{ start: '08:00', lunch: '12:00', return: '13:31', end: '18:00' }}
        nextStep="return"
        timeFormat="24h"
        disabled={false}
        onRecordNow={() => undefined}
        onRecordScheduled={() => undefined}
        onEdit={() => undefined}
        onClear={() => undefined}
      />
    </div>
  ),
};

export const TimelineSubmittingState: Story = {
  render: () => (
    <div className="grid max-w-6xl gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
      <LiveTimerCard
        workedMinutes={240}
        expectedDailyMinutes={480}
        progressPercent={50}
        phase="on_lunch"
        nextStep="return"
        scheduledTime="13:31"
        timeFormat="24h"
        locked={false}
        submitting={true}
        onQuickPunch={() => undefined}
        onRecordScheduled={() => undefined}
        onOpenManual={() => undefined}
      />

      <WorkTimelineCard
        steps={TIMELINE_STEPS}
        events={{ start: '08:00', lunch: '12:31', return: null, end: null }}
        scheduledTimes={{ start: '08:00', lunch: '12:00', return: '13:31', end: '18:00' }}
        nextStep="return"
        timeFormat="24h"
        disabled={true}
        submitting={true}
        onRecordNow={() => undefined}
        onRecordScheduled={() => undefined}
        onEdit={() => undefined}
        onClear={() => undefined}
      />
    </div>
  ),
};

export const TimelineLockedAndPartialEnd: Story = {
  render: () => (
    <div className="grid max-w-6xl gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
      <LiveTimerCard
        workedMinutes={0}
        expectedDailyMinutes={480}
        progressPercent={0}
        phase="not_started"
        nextStep="start"
        scheduledTime="08:00"
        timeFormat="24h"
        locked={true}
        submitting={false}
        onQuickPunch={() => undefined}
        onRecordScheduled={() => undefined}
        onOpenManual={() => undefined}
      />

      <WorkTimelineCard
        steps={TIMELINE_STEPS}
        events={{ start: null, lunch: null, return: null, end: '17:00' }}
        scheduledTimes={{ start: '08:00', lunch: '12:00', return: null, end: '17:00' }}
        nextStep={null}
        timeFormat="24h"
        disabled={false}
        onRecordNow={() => undefined}
        onRecordScheduled={() => undefined}
        onEdit={() => undefined}
        onClear={() => undefined}
      />
    </div>
  ),
};

function TimeOffExpandedDemo() {
  const [startInput, setStartInput] = useState('15:00');
  const [endInput, setEndInput] = useState('15:15');
  const [reasonInput, setReasonInput] = useState('Quick errand');

  return (
    <TimeOffBar
      entries={[
        { id: '1', start: '15:00', end: '15:15', reason: 'Quick errand' },
      ]}
      summary="1 entry · 15m"
      activeTimer={false}
      expanded
      locked={false}
      submitting={false}
      timeFormat="24h"
      startInput={startInput}
      endInput={endInput}
      reasonInput={reasonInput}
      draftDurationMinutes={15}
      errorMessage=""
      onToggleTimer={() => undefined}
      onToggleExpand={() => undefined}
      onStartInputChange={setStartInput}
      onEndInputChange={setEndInput}
      onReasonInputChange={setReasonInput}
      onSubmitManual={e => e.preventDefault()}
      onEditEntry={() => undefined}
      onRemoveEntry={() => undefined}
      snackActive
      snackCountdown="14:22"
      onOpenSnackModal={() => undefined}
    />
  );
}

export const TimeOffExpanded: Story = {
  render: () => <TimeOffExpandedDemo />,
};

export const DailyAndMonthlySummaries: Story = {
  render: () => (
    <div className="max-w-5xl space-y-5">
      <DailySummaryCard
        daily={{
          morningMinutes: 240,
          lunchMinutes: 60,
          afternoonMinutes: null,
          snackMinutes: 15,
          timeOffMinutes: 0,
          workedMinutes: 240,
          extraMinutes: 0,
          owedMinutes: 0,
          nonWorkingDay: false,
        }}
        liveProgress={{
          phase: 'working_afternoon',
          nextStep: 'end',
          workedMinutes: 312,
          morningElapsedMinutes: 240,
          lunchElapsedMinutes: 60,
          afternoonElapsedMinutes: 72,
          progressPercent: 65,
        }}
      />

      <MonthlySummaryCard
        balance={{
          month: '2026-12',
          completedDays: 8,
          totalWorkedMinutes: 3840,
          totalExpectedMinutes: 3840,
          netMinutes: 15,
          extraMinutes: 15,
          owedMinutes: 0,
        }}
      />
    </div>
  ),
};

export const SnackBreakRoutine: Story = {
  render: () => (
    <SnackBreakModal
      open
      onClose={() => undefined}
      snackBreakMode="TWO_PERIODS"
      snackBreakMinutes={15}
      events={{ start: '08:30', lunch: '12:00', return: '13:00', end: null }}
      snackBreaks={[
        {
          id: 'sb-1',
          period: 'MORNING',
          start: '10:00',
          end: '10:15',
          startIso: '2026-12-13T10:00:00.000Z',
          endIso: '2026-12-13T10:15:00.000Z',
        },
        {
          id: 'sb-2',
          period: 'AFTERNOON',
          start: '15:30',
          end: null,
          startIso: '2026-12-13T15:30:00.000Z',
          endIso: null,
        },
      ]}
      activeSnack={{
        id: 'sb-2',
        period: 'AFTERNOON',
        start: '15:30',
        end: null,
        startIso: '2026-12-13T15:30:00.000Z',
        endIso: null,
      }}
      remainingSeconds={862}
      locked={false}
      submitting={false}
      timeFormat="24h"
      errorMessage=""
      onStartSnack={() => undefined}
      onStopSnack={() => undefined}
      onUpdateSnack={async () => true}
      onDeleteSnack={() => undefined}
    />
  ),
};

export const AutoEndConfirmationBanner: Story = {
  render: () => (
    <div className="max-w-5xl">
      <AutoEndBanner
        pendingConfirmations={[
          {
            id: 'session-prev',
            workDate: '2026-12-13',
            startTime: '2026-12-13T11:30:00.000Z',
            lunchTime: '2026-12-13T15:00:00.000Z',
            returnTime: '2026-12-13T16:00:00.000Z',
            endTime: '2026-12-13T20:30:00.000Z',
            notes: null,
            autoEnded: true,
            autoEndConfirmedAt: null,
            timeOffs: [],
            snackBreaks: [],
          },
        ]}
        timeFormat="24h"
        confirmingDate={null}
        submitting={false}
        onEdit={() => undefined}
        onConfirm={() => undefined}
      />
    </div>
  ),
};
