export const NAME_MIN_LENGTH = 2;
export const NAME_MAX_LENGTH = 100;
export const EMAIL_MAX_LENGTH = 254;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LETTER_REGEX = /[A-Za-z]/;
const DIGIT_REGEX = /[0-9]/;
const SPECIAL_CHAR_REGEX = /[^A-Za-z0-9\s]/;

export type NameValidationError = 'required' | 'tooShort' | 'tooLong';
export type EmailValidationError = 'required' | 'invalid' | 'tooLong';
export type PasswordValidationError = 'required' | 'tooShort' | 'tooLong' | 'weak';
export type ConfirmPasswordValidationError = 'required' | 'mismatch';

export interface PasswordRuleStatus {
  minLength: boolean;
  hasLetter: boolean;
  hasNumber: boolean;
  hasSpecialChar: boolean;
}

export function validateName(value: string): NameValidationError | null {
  const trimmed = value.trim();

  if (trimmed.length === 0) return 'required';

  if (trimmed.length < NAME_MIN_LENGTH) return 'tooShort';

  if (trimmed.length > NAME_MAX_LENGTH) return 'tooLong';

  return null;
}

export function validateEmail(value: string): EmailValidationError | null {
  const trimmed = value.trim();

  if (trimmed.length === 0) return 'required';

  if (trimmed.length > EMAIL_MAX_LENGTH) return 'tooLong';

  if (!EMAIL_REGEX.test(trimmed)) return 'invalid';

  return null;
}

export function getPasswordRuleStatus(password: string): PasswordRuleStatus {
  return {
    minLength: password.length >= PASSWORD_MIN_LENGTH,
    hasLetter: LETTER_REGEX.test(password),
    hasNumber: DIGIT_REGEX.test(password),
    hasSpecialChar: SPECIAL_CHAR_REGEX.test(password),
  };
}

export function validatePassword(password: string): PasswordValidationError | null {
  if (password.length === 0) return 'required';

  if (password.length < PASSWORD_MIN_LENGTH) return 'tooShort';

  if (password.length > PASSWORD_MAX_LENGTH) return 'tooLong';

  const status = getPasswordRuleStatus(password);

  if (!status.hasLetter || !status.hasNumber || !status.hasSpecialChar)
    return 'weak';

  return null;
}

export function validateConfirmPassword(
  password: string,
  confirmPassword: string,
): ConfirmPasswordValidationError | null {
  if (confirmPassword.length === 0) return 'required';

  if (password !== confirmPassword) return 'mismatch';

  return null;
}
