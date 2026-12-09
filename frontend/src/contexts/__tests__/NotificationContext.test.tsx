import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { NotificationProvider } from '@/contexts/NotificationContext';
import { useNotification } from '@/hooks/useNotification';

function TestTrigger() {
  const notification = useNotification();
  return (
    <button type="button" onClick={() => notification.success('Work schedule saved.')}>
      Trigger Save
    </button>
  );
}

describe('NotificationProvider', () => {
  it('should display and dismiss entity-specific notifications', async () => {
    const user = userEvent.setup();

    render(
      <NotificationProvider>
        <TestTrigger />
      </NotificationProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Trigger Save' }));
    expect(screen.getByText('Work schedule saved.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(screen.queryByText('Work schedule saved.')).not.toBeInTheDocument();
  });
});
