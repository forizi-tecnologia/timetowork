import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ComponentProps } from 'react';
import { TimeInput } from './TimeInput';

const meta: Meta<typeof TimeInput> = {
  title: 'UI/TimeInput',
  component: TimeInput,
  tags: ['autodocs'],
  args: {
    label: 'Start time',
    timeFormat: '24h',
    required: true,
    centered: false,
  },
  argTypes: {
    timeFormat: {
      control: 'inline-radio',
      options: ['24h', '12h'],
    },
  },
};

export default meta;

type Story = StoryObj<typeof TimeInput>;

function Format24hDemo(args: ComponentProps<typeof TimeInput>) {
  const [value, setValue] = useState('08:30');

  return (
    <div className="max-w-xs space-y-2">
      <TimeInput {...args} value={value} onChange={setValue} />
      <p className="text-xs text-slate-500 dark:text-slate-400">Stored 24h value: {value || '--'}</p>
    </div>
  );
}

function Format12hDemo() {
  const [value, setValue] = useState('17:45');

  return (
    <div className="max-w-xs space-y-2">
      <TimeInput label="Expected end" timeFormat="12h" required value={value} onChange={setValue} />
      <p className="text-xs text-slate-500 dark:text-slate-400">Stored 24h value: {value || '--'}</p>
    </div>
  );
}

export const Format24h: Story = {
  render: args => <Format24hDemo {...args} />,
};

export const Format12h: Story = {
  render: () => <Format12hDemo />,
};

export const WithError: Story = {
  args: {
    value: '13:00',
    error: 'Start time must be earlier than lunch time.',
  },
};
