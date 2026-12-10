import { useContext, useState, type ChangeEvent, type FocusEvent } from 'react';
import { getEmailErrorMessage } from '@/components/auth/authFormErrors';
import { I18nContext } from '@/hooks/useI18n';
import { LOCALES } from '@/locales';
import { EMAIL_MAX_LENGTH, validateEmail } from '@/utils/authValidation';
import { Input, type InputProps } from './Input';

export interface EmailInputProps extends Omit<InputProps, 'type' | 'label'> {
  label?: string;
  validateOnBlur?: boolean;
  onValueChange?: (value: string) => void;
  onValidChange?: (valid: boolean) => void;
}

export function EmailInput({
  label,
  required = false,
  autoComplete = 'email',
  maxLength = EMAIL_MAX_LENGTH,
  placeholder,
  value = '',
  error,
  validateOnBlur = true,
  onChange,
  onBlur,
  onValueChange,
  onValidChange,
  ...rest
}: EmailInputProps) {
  const i18n = useContext(I18nContext);
  const t = i18n?.t ?? LOCALES['en-US'];
  const [internalError, setInternalError] = useState<string | undefined>();

  function computeError(raw: string): string | undefined {
    if (!required && raw.trim().length === 0) return undefined;

    return getEmailErrorMessage(raw, t.auth.validation);
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>): void {
    const nextValue = event.target.value;

    const isEmailValid =
      !required && nextValue.trim().length === 0
        ? true
        : validateEmail(nextValue) === null;

    onChange?.(event);
    onValueChange?.(nextValue);
    onValidChange?.(isEmailValid);

    if (internalError !== undefined) setInternalError(computeError(nextValue));
  }

  function handleBlur(event: FocusEvent<HTMLInputElement>): void {
    if (validateOnBlur) setInternalError(computeError(event.target.value));

    onBlur?.(event);
  }

  return (
    <Input
      type="email"
      inputMode="email"
      label={label ?? t.auth.login.emailLabel}
      placeholder={placeholder ?? t.auth.login.emailPlaceholder}
      required={required}
      autoComplete={autoComplete}
      maxLength={maxLength}
      value={value}
      error={error ?? internalError}
      onChange={handleChange}
      onBlur={handleBlur}
      {...rest}
    />
  );
}
