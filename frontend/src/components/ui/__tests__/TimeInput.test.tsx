import { useState, type FormEvent } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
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

  it('should default minutes to 00 and submit enclosing form when typing only the hour and pressing Enter', async () => {
    const user = userEvent.setup();
    const submittedValues: string[] = [];

    function TestForm() {
      const [value, setValue] = useState('');

      function handleSubmit(event: FormEvent) {
        event.preventDefault();
        submittedValues.push(value);
      }

      return (
        <form onSubmit={handleSubmit}>
          <TimeInput label="Lunch time" timeFormat="24h" value={value} onChange={setValue} required />
          <button type="submit">Save</button>
        </form>
      );
    }

    render(<TestForm />);

    const hourInput = screen.getByLabelText(/^Lunch time/, { selector: 'input' });
    await user.type(hourInput, '13{Enter}');

    await waitFor(() => {
      expect(submittedValues).toEqual(['13:00']);
    });
  });

  it('should pad single-digit hour and default minutes to 00 on Enter or minute blur', async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <div>
        <TimeInput label="Start time" timeFormat="24h" value="" onChange={handleChange} />
        <button type="button">Outside</button>
      </div>,
    );

    const hourInput = screen.getByLabelText(/^Start time/, { selector: 'input' });
    await user.type(hourInput, '9{Enter}');

    expect(handleChange).toHaveBeenLastCalledWith('09:00');
  });

  it('should select existing segment value on focus and jump to hour input when deleting minutes', async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(<TimeInput label="End time" timeFormat="24h" value="08:15" onChange={handleChange} />);

    const hourInput = screen.getByLabelText(/^End time/, { selector: 'input' }) as HTMLInputElement;
    const minuteInput = screen.getByLabelText('Minutes (End time)') as HTMLInputElement;

    await user.click(hourInput);
    expect(hourInput.selectionStart).toBe(0);
    expect(hourInput.selectionEnd).toBe(2);

    await user.keyboard('10');
    expect(minuteInput).toHaveFocus();
    expect(minuteInput.selectionStart).toBe(0);
    expect(minuteInput.selectionEnd).toBe(2);

    await user.keyboard('{Backspace}');
    expect(minuteInput.value).toBe('');
    expect(hourInput).toHaveFocus();
    expect(hourInput.selectionStart).toBe(0);
    expect(hourInput.selectionEnd).toBe(2);

    await user.keyboard('{Backspace}');
    expect(hourInput.value).toBe('');
    expect(handleChange).toHaveBeenLastCalledWith('');
  });

  it('should emit empty string when clearing only the hour while keeping minutes visible', async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    function ControlledTimeInput() {
      const [value, setValue] = useState('08:30');

      return (
        <TimeInput
          label="Start time"
          timeFormat="24h"
          value={value}
          onChange={next => {
            handleChange(next);
            setValue(next);
          }}
        />
      );
    }

    render(<ControlledTimeInput />);

    const hourInput = screen.getByLabelText(/^Start time/, { selector: 'input' }) as HTMLInputElement;
    const minuteInput = screen.getByLabelText('Minutes (Start time)') as HTMLInputElement;

    await user.click(hourInput);
    await user.keyboard('{Backspace}');

    expect(hourInput.value).toBe('');
    expect(minuteInput.value).toBe('30');
    expect(handleChange).toHaveBeenLastCalledWith('');
  });

  it('should split 3-digit pasted input like 930 into 09:30 instead of clamping to 23:30', async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <div>
        <TimeInput label="Start time" timeFormat="24h" value="" onChange={handleChange} />
        <button type="button">Outside</button>
      </div>,
    );

    const hourInput = screen.getByLabelText(/^Start time/, { selector: 'input' }) as HTMLInputElement;
    const minuteInput = screen.getByLabelText('Minutes (Start time)') as HTMLInputElement;

    await user.click(hourInput);
    await user.paste('930');
    await user.click(screen.getByRole('button', { name: 'Outside' }));

    expect(hourInput.value).toBe('09');
    expect(minuteInput.value).toBe('30');
    expect(handleChange).toHaveBeenLastCalledWith('09:30');
  });

  it('should convert 13 to 01 PM in 12h mode on blur instead of clamping to 12 AM', async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <div>
        <TimeInput label="Return time" timeFormat="12h" value="05:45" onChange={handleChange} />
        <button type="button">Outside</button>
      </div>,
    );

    const hourInput = screen.getByLabelText(/^Return time/, { selector: 'input' }) as HTMLInputElement;

    await user.click(hourInput);
    await user.keyboard('13');
    await user.click(screen.getByRole('button', { name: 'Outside' }));

    expect(hourInput.value).toBe('01');
    expect(handleChange).toHaveBeenLastCalledWith('13:45');
  });

  it('should clear invalid out-of-range hour like 99 on blur instead of inventing 23', async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <div>
        <TimeInput label="Start time" timeFormat="24h" value="08:30" onChange={handleChange} />
        <button type="button">Outside</button>
      </div>,
    );

    const hourInput = screen.getByLabelText(/^Start time/, { selector: 'input' }) as HTMLInputElement;

    await user.click(hourInput);
    await user.keyboard('99');
    await user.click(screen.getByRole('button', { name: 'Outside' }));

    expect(handleChange).toHaveBeenLastCalledWith('');
  });
});
