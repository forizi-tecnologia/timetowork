import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ComponentProps } from 'react';
import { EmailInput } from './EmailInput';

const meta: Meta<typeof EmailInput> = {
  title: 'UI/EmailInput',
  component: EmailInput,
  tags: ['autodocs'],
  args: {
    required: true,
    validateOnBlur: true,
    helperText: 'Blur the field with an invalid email to preview built-in validation.',
  },
};

export default meta;

type Story = StoryObj<typeof EmailInput>;

function InteractiveEmailDemo(args: ComponentProps<typeof EmailInput>) {
  const [email, setEmail] = useState('');
  const [valid, setValid] = useState(false);

  return (
    <div className="max-w-sm space-y-3">
      <EmailInput
        {...args}
        value={email}
        onChange={e => setEmail(e.target.value)}
        onValidChange={setValid}
      />
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Current validity: <strong>{valid ? 'Valid' : 'Invalid / incomplete'}</strong>
      </p>
    </div>
  );
}

export const InteractiveValidation: Story = {
  render: args => <InteractiveEmailDemo {...args} />,
};

export const WithExternalError: Story = {
  args: {
    value: 'taken@forizi.com.br',
    error: 'An account with this email already exists.',
    helperText: undefined,
  },
};
