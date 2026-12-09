import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from '../ConfirmDialog';
import { LoadingOverlay } from '../LoadingOverlay';

describe('ConfirmDialog and LoadingOverlay', () => {
  it('should trigger onConfirm and onCancel appropriately', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <ConfirmDialog
        open
        title="Delete time off"
        message="Remove this time off entry from today's session?"
        confirmLabel="Delete entry"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Delete entry' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('should close dialog on Escape key when not loading', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();

    render(
      <ConfirmDialog
        open
        title="Reset session"
        message="Clear registered events?"
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />,
    );

    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('should render contextual loading message only when visible', () => {
    const { rerender } = render(<LoadingOverlay visible={false} message="Loading work sessions..." />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    rerender(<LoadingOverlay visible message="Loading work sessions..." />);
    expect(screen.getByRole('dialog', { name: 'Loading work sessions...' })).toBeInTheDocument();
  });
});
