import type { Meta, StoryObj } from '@storybook/react-vite';
import { Play, Save, Trash2 } from 'lucide-react';
import { Button } from './Button';

const meta: Meta<typeof Button> = {
  title: 'UI/Button',
  component: Button,
  tags: ['autodocs'],
  args: {
    children: 'Save work schedule',
    variant: 'primary',
    size: 'md',
    loading: false,
    disabled: false,
  },
  argTypes: {
    variant: {
      control: 'select',
      options: ['primary', 'secondary', 'danger', 'ghost'],
    },
    size: {
      control: 'select',
      options: ['sm', 'md', 'lg'],
    },
  },
};

export default meta;

type Story = StoryObj<typeof Button>;

export const Primary: Story = {};

export const Variants: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="primary">
        <Save className="h-4 w-4" aria-hidden="true" />
        <span>Primary</span>
      </Button>
      <Button variant="secondary">
        <Play className="h-4 w-4" aria-hidden="true" />
        <span>Secondary</span>
      </Button>
      <Button variant="danger">
        <Trash2 className="h-4 w-4" aria-hidden="true" />
        <span>Danger</span>
      </Button>
      <Button variant="ghost">Ghost</Button>
    </div>
  ),
};

export const Sizes: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Button size="sm">Small</Button>
      <Button size="md">Medium</Button>
      <Button size="lg">Large</Button>
    </div>
  ),
};

export const LoadingGuard: Story = {
  args: {
    loading: true,
    children: 'Saving...',
  },
};
