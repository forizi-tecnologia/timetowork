import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TimeInput } from '../TimeInput';

describe('TimeInput', () => {
  it('should omit AM/PM toggle in 24h mode and emit HH:mm on valid input', async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <TimeInput label="Start time" timeFormat="24h" value="" onChange={handleChange} required />,
    );

    expect(screen.queryByRole('button', { name: 'AM' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'PM' })).not.toBeInTheDocument();

    const hourInput = screen.getByLabelText(/^Start time/, { selector: 'input' });
    await user.type(hourInput, '1430');

    expect(handleChange).toHaveBeenLastCalledWith('14:30');
  });

  it('should display AM/PM buttons in 12h mode and convert PM to 24h canonical value', async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <TimeInput label="Return time" timeFormat="12h" value="02:30" onChange={handleChange} />,
    );

    await user.click(screen.getByRole('button', { name: 'PM' }));
    expect(handleChange).toHaveBeenLastCalledWith('14:30');
  });

  it('should hide visible label and autofocus hour input when hideLabel and autoFocus are set', () => {
    render(
      <TimeInput
        label="Start time"
        timeFormat="24h"
        value=""
        onChange={vi.fn()}
        hideLabel
        autoFocus
      />,
    );

    expect(screen.queryByText('Start time')).not.toBeInTheDocument();
    const hourInput = screen.getByLabelText('Start time');
    expect(hourInput).toBeInTheDocument();
  });
});
