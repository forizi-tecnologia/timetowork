import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { DatePicker } from './DatePicker';

const meta: Meta<typeof DatePicker> = {
  title: 'UI/DatePicker',
  component: DatePicker,
  tags: ['autodocs'],
};

export default meta;

type Story = StoryObj<typeof DatePicker>;

function InteractiveDatePickerDemo({
  disabled = false,
  defaultOpen = false,
}: {
  disabled?: boolean;
  defaultOpen?: boolean;
}) {
  const [date, setDate] = useState('2026-12-12');

  return (
    <div className="min-h-[380px] space-y-3">
      <DatePicker
        value={date}
        onChange={setDate}
        ariaLabel="Select work date"
        workingDays={[1, 2, 3, 4, 5]}
        disabled={disabled}
        defaultOpen={defaultOpen}
      />
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Selected ISO value: <span className="font-mono font-semibold">{date}</span>
      </p>
    </div>
  );
}

export const Default: Story = {
  render: () => <InteractiveDatePickerDemo />,
};

export const OpenCalendar: Story = {
  render: () => <InteractiveDatePickerDemo defaultOpen />,
};

export const Disabled: Story = {
  render: () => <InteractiveDatePickerDemo disabled />,
};
