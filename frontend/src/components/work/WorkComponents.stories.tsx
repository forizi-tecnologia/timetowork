import type { Meta, StoryObj } from '@storybook/react-vite';
import { Coffee, Play } from 'lucide-react';
import { useState } from 'react';
import { DailySummaryCard } from './DailySummaryCard';
import { TimeOffBar } from './TimeOffBar';
import { WorkdayCard } from './WorkdayCard';

const meta: Meta = {
  title: 'Work/Domain Cards',
  tags: ['autodocs'],
};

export default meta;

type Story = StoryObj;

export const WorkdayCards: Story = {
  render: () => (
    <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
      <WorkdayCard
        label="Start"
        icon={Play}
        recordedValue="08:30"
        timeFormat="24h"
        disabled={false}
        onRecordNow={() => undefined}
        onEdit={() => undefined}
        onClear={() => undefined}
      />
      <WorkdayCard
        label="Lunch"
        icon={Coffee}
        recordedValue={null}
        timeFormat="24h"
        disabled={false}
        onRecordNow={() => undefined}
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
    />
  );
}

export const TimeOffExpanded: Story = {
  render: () => <TimeOffExpandedDemo />,
};

export const DailySummaryComplete: Story = {
  render: () => (
    <DailySummaryCard
      daily={{
        morningMinutes: 210,
        lunchMinutes: 60,
        afternoonMinutes: 270,
        timeOffMinutes: 15,
        workedMinutes: 480,
        extraMinutes: 0,
        owedMinutes: 0,
      }}
      selectedDate="2026-12-10"
      balance={{
        month: '2026-12',
        completedDays: 8,
        totalWorkedMinutes: 3840,
        totalExpectedMinutes: 3840,
        netMinutes: 0,
        extraMinutes: 0,
        owedMinutes: 0,
      }}
    />
  ),
};
