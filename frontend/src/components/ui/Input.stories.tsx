import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ComponentProps } from 'react';
import { Input } from './Input';

const meta: Meta<typeof Input> = {
  title: 'UI/Input',
  component: Input,
  tags: ['autodocs'],
  args: {
    label: 'Reason',
    placeholder: 'Optional note (max 100 chars)',
    required: false,
    disabled: false,
  },
};

export default meta;

type Story = StoryObj<typeof Input>;

function DefaultInputDemo(args: ComponentProps<typeof Input>) {
  const [value, setValue] = useState('');

  return <Input {...args} value={value} onChange={e => setValue(e.target.value)} />;
}

export const Default: Story = {
  render: args => <DefaultInputDemo {...args} />,
};

export const RequiredWithError: Story = {
  args: {
    label: 'Name',
    required: true,
    value: 'A',
    error: 'Name must be between 2 and 100 characters.',
  },
};

export const WithHelperText: Story = {
  args: {
    label: 'Expected daily minutes',
    type: 'number',
    required: true,
    value: '480',
    helperText: '60 to 999 minutes (480 = 8 hours).',
  },
};

export const Disabled: Story = {
  args: {
    label: 'Email',
    value: 'user@forizi.com.br',
    disabled: true,
  },
};
