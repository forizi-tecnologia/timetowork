import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ComponentProps } from 'react';
import { PasswordRulesChecklist } from '@/components/auth/PasswordRulesChecklist';
import { PasswordInput } from './PasswordInput';

const meta: Meta<typeof PasswordInput> = {
  title: 'UI/PasswordInput',
  component: PasswordInput,
  tags: ['autodocs'],
  args: {
    label: 'Password',
    placeholder: 'Enter your password',
    required: true,
    autoComplete: 'current-password',
  },
};

export default meta;

type Story = StoryObj<typeof PasswordInput>;

function DefaultPasswordDemo(args: ComponentProps<typeof PasswordInput>) {
  const [value, setValue] = useState('');

  return (
    <div className="max-w-sm">
      <PasswordInput {...args} value={value} onChange={e => setValue(e.target.value)} />
    </div>
  );
}

function PasswordStrengthDemo() {
  const [password, setPassword] = useState('Strong1!');

  return (
    <div className="max-w-sm space-y-3">
      <PasswordInput
        label="New password"
        placeholder="Create a strong password"
        required
        autoComplete="new-password"
        value={password}
        onChange={e => setPassword(e.target.value)}
      />
      <PasswordRulesChecklist password={password} />
    </div>
  );
}

export const Default: Story = {
  render: args => <DefaultPasswordDemo {...args} />,
};

export const WithStrengthChecklist: Story = {
  render: () => <PasswordStrengthDemo />,
};
