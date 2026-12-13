import type { Meta, StoryObj } from '@storybook/react-vite';
import { useLoading } from '@/hooks/useLoading';
import { useNotification } from '@/hooks/useNotification';
import { Button } from './Button';
import { LanguageToggle } from './LanguageToggle';
import { LoadingSpinner } from './LoadingSpinner';

const meta: Meta = {
  title: 'UI/Feedback, Loading & Toggles',
  tags: ['autodocs'],
};

export default meta;

type Story = StoryObj;

function NotificationShowcase() {
  const notification = useNotification();

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Entity-specific notifications only — never use &quot;com sucesso&quot; or &quot;successfully&quot;.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="primary"
          onClick={() => notification.success('Time entry saved.')}
        >
          Trigger Success Toast
        </Button>
        <Button
          variant="secondary"
          onClick={() =>
            notification.warning(
              'Invalid time sequence.',
              'Start time must be earlier than lunch time.',
            )
          }
        >
          Trigger Warning Toast
        </Button>
        <Button
          variant="danger"
          onClick={() =>
            notification.error('Unable to save work schedule.', 'Select at least one working day.')
          }
        >
          Trigger Error Toast
        </Button>
        <Button
          variant="ghost"
          onClick={() => notification.info('Time off started.', 'Started at 15:00.')}
        >
          Trigger Info Toast
        </Button>
      </div>
    </div>
  );
}

export const Notifications: Story = {
  render: () => <NotificationShowcase />,
};

function LoadingOverlayShowcase() {
  const { showLoading, hideLoading } = useLoading();

  function handlePreview() {
    showLoading('Loading work sessions...');
    window.setTimeout(() => hideLoading(), 1200);
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <LoadingSpinner size="sm" />
      <LoadingSpinner size="md" />
      <LoadingSpinner size="lg" />
      <Button variant="secondary" onClick={handlePreview}>
        Preview LoadingOverlay (1.2s)
      </Button>
    </div>
  );
}

export const LoadingControls: Story = {
  render: () => <LoadingOverlayShowcase />,
};

export const LanguageToggleControl: Story = {
  render: () => (
    <div className="flex min-h-[140px] items-start gap-6">
      <div className="flex items-center gap-3">
        <LanguageToggle />
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Pill toggle (public/auth headers)
        </span>
      </div>

      <div className="flex items-center gap-3">
        <LanguageToggle variant="flag-menu" />
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Circular flag menu (sidebar)
        </span>
      </div>
    </div>
  ),
};
