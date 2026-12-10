import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Input } from '../Input';
import { Select } from '../Select';

describe('Input and Select', () => {
  it('should mark required input and render actionable validation error', () => {
    render(
      <Input
        label="Lunch time"
        required
        error="Lunch time is required."
        value=""
        onChange={() => undefined}
      />,
    );

    const input = screen.getByLabelText(/Lunch time/);
    expect(input).toHaveAttribute('aria-required', 'true');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('autocomplete', 'off');
    expect(screen.getByRole('alert')).toHaveTextContent('Lunch time is required.');
  });

  it('should render select options and helper text when no error exists', () => {
    render(
      <Select
        label="Schedule type"
        required
        helperText="Choose continuous or split shift."
        options={[
          { value: 'CONTINUOUS', label: 'Continuous (08:30 - 17:30)' },
          { value: 'SPLIT', label: 'Split (08:30 - 13:00 / 14:00 - 17:30)' },
        ]}
        value="CONTINUOUS"
        onChange={() => undefined}
      />,
    );

    const select = screen.getByLabelText(/Schedule type/);
    expect(select).toHaveAttribute('aria-required', 'true');
    expect(select).toHaveAttribute('autocomplete', 'off');
    expect(screen.getByText('Choose continuous or split shift.')).toBeInTheDocument();
  });
});
