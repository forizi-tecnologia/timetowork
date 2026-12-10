import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider, LOCALE_STORAGE_KEY } from '@/contexts/I18nContext';
import { EmailInput } from '../EmailInput';

function ControlledEmailField({
  required = true,
  onValidChange,
}: {
  required?: boolean;
  onValidChange?: (valid: boolean) => void;
}) {
  const [value, setValue] = useState('');

  return (
    <EmailInput
      label="Email"
      required={required}
      value={value}
      onChange={e => setValue(e.target.value)}
      onValidChange={onValidChange}
    />
  );
}

describe('EmailInput', () => {
  it('should enforce email attributes, validate on blur, and clear once valid', async () => {
    const user = userEvent.setup();
    const onValidChange = vi.fn();

    render(<ControlledEmailField onValidChange={onValidChange} />);

    const input = screen.getByLabelText(/Email/i);
    expect(input).toHaveAttribute('type', 'email');
    expect(input).toHaveAttribute('autocomplete', 'email');
    expect(input).toHaveAttribute('maxlength', '254');
    expect(input).toHaveAttribute('aria-required', 'true');

    await user.click(input);
    await user.tab();
    expect(screen.getByRole('alert')).toHaveTextContent('Email is required.');

    await user.type(input, 'invalid-email');
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email address.');
    expect(onValidChange).toHaveBeenLastCalledWith(false);

    await user.clear(input);
    await user.type(input, 'dev@forizi.com.br');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(onValidChange).toHaveBeenLastCalledWith(true);
  });

  it('should render localized Portuguese validation messages when pt-BR locale is active', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'pt-BR');

    render(
      <I18nProvider>
        <ControlledEmailField />
      </I18nProvider>,
    );

    const input = screen.getByLabelText(/Email/i);
    await user.type(input, 'nao-valido');
    await user.tab();

    expect(screen.getByRole('alert')).toHaveTextContent('Informe um endereço de e-mail válido.');
  });
});
