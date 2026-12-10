import type { TranslationSchema } from '@/locales';
import {
  validateConfirmPassword,
  validateEmail,
  validateName,
  validatePassword,
  type ConfirmPasswordValidationError,
  type EmailValidationError,
  type NameValidationError,
  type PasswordValidationError,
} from '@/utils/authValidation';

type ValidationDict = TranslationSchema['auth']['validation'];

const NAME_ERROR_KEY: Record<NameValidationError, keyof ValidationDict> = {
  required: 'nameRequired',
  tooShort: 'nameTooShort',
  tooLong: 'nameTooLong',
};

const EMAIL_ERROR_KEY: Record<EmailValidationError, keyof ValidationDict> = {
  required: 'emailRequired',
  invalid: 'emailInvalid',
  tooLong: 'emailTooLong',
};

const PASSWORD_ERROR_KEY: Record<PasswordValidationError, keyof ValidationDict> = {
  required: 'passwordRequired',
  tooShort: 'passwordTooShort',
  tooLong: 'passwordTooLong',
  weak: 'passwordWeak',
};

const CONFIRM_PASSWORD_ERROR_KEY: Record<ConfirmPasswordValidationError, keyof ValidationDict> = {
  required: 'confirmPasswordRequired',
  mismatch: 'confirmPasswordMismatch',
};

export function getNameErrorMessage(value: string, validation: ValidationDict): string | undefined {
  const error = validateName(value);

  if (!error) return undefined;

  return validation[NAME_ERROR_KEY[error]];
}

export function getEmailErrorMessage(value: string, validation: ValidationDict): string | undefined {
  const error = validateEmail(value);

  if (!error) return undefined;

  return validation[EMAIL_ERROR_KEY[error]];
}

export function getPasswordErrorMessage(
  value: string,
  validation: ValidationDict,
): string | undefined {
  const error = validatePassword(value);

  if (!error) return undefined;

  return validation[PASSWORD_ERROR_KEY[error]];
}

export function getConfirmPasswordErrorMessage(
  password: string,
  confirmPassword: string,
  validation: ValidationDict,
): string | undefined {
  const error = validateConfirmPassword(password, confirmPassword);

  if (!error) return undefined;

  return validation[CONFIRM_PASSWORD_ERROR_KEY[error]];
}
