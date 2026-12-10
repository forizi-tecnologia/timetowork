import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ComponentProps } from 'react';
import { Select } from './Select';

const meta: Meta<typeof Select> = {
  title: 'UI/Select',
  component: Select,
  tags: ['autodocs'],
  args: {
    label: 'Timezone',
    required: true,
    helperText: 'Select your IANA timezone.',
    options: [
      { value: 'America/Sao_Paulo', label: 'America/Sao_Paulo' },
      { value: 'America/New_York', label: 'America/New_York' },
      { value: 'Europe/Lisbon', label: 'Europe/Lisbon' },
      { value: 'UTC', label: 'UTC' },
    ],
  },
};

export default meta;

type Story = StoryObj<typeof Select>;

function DefaultSelectDemo(args: ComponentProps<typeof Select>) {
  const [value, setValue] = useState('America/Sao_Paulo');

  return (
    <div className="max-w-sm">
      <Select {...args} value={value} onChange={e => setValue(e.target.value)} />
    </div>
  );
}

export const Default: Story = {
  render: args => <DefaultSelectDemo {...args} />,
};

export const WithError: Story = {
  args: {
    value: '',
    placeholder: 'Select a timezone',
    error: 'Select a valid IANA timezone.',
  },
};
