import { z } from 'zod';
import { ValidationError } from '../../shared/errors/AppError';
import type { SupportedLocale } from '../../shared/email/email.types';

export const NAME_MIN_LENGTH = 2;
export const NAME_MAX_LENGTH = 100;
export const EMAIL_MAX_LENGTH = 254;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const RESET_TOKEN_MAX_LENGTH = 128;
export const GOOGLE_CREDENTIAL_MAX_LENGTH = 8192;

const LETTER_PATTERN = /[A-Za-z]/;
const DIGIT_PATTERN = /[0-9]/;
const SPECIAL_CHAR_PATTERN = /[^A-Za-z0-9\s]/;

const FIELD_ERROR_CODE_MAP: Record<string, string> = {
  name: 'AUTH_NAME_INVALID',
  email: 'AUTH_EMAIL_INVALID',
  password: 'AUTH_PASSWORD_WEAK',
  confirmPassword: 'AUTH_PASSWORD_MISMATCH',
  acceptedTerms: 'AUTH_TERMS_REQUIRED',
  token: 'AUTH_RESET_TOKEN_INVALID',
  locale: 'AUTH_LOCALE_INVALID',
  confirmation: 'AUTH_DELETE_CONFIRMATION_INVALID',
  credential: 'AUTH_GOOGLE_CREDENTIAL_REQUIRED',
};

const nameSchema = z
  .string({ error: `Name must be between ${NAME_MIN_LENGTH} and ${NAME_MAX_LENGTH} characters.` })
  .trim()
  .min(NAME_MIN_LENGTH, `Name must be between ${NAME_MIN_LENGTH} and ${NAME_MAX_LENGTH} characters.`)
  .max(NAME_MAX_LENGTH, `Name must be between ${NAME_MIN_LENGTH} and ${NAME_MAX_LENGTH} characters.`);

const emailSchema = z
  .string({ error: 'Please enter a valid email address.' })
  .trim()
  .toLowerCase()
  .min(1, 'Please enter a valid email address.')
  .max(EMAIL_MAX_LENGTH, `Email must be at most ${EMAIL_MAX_LENGTH} characters.`)
  .pipe(z.email('Please enter a valid email address.'));

const strongPasswordSchema = z
  .string({ error: 'Password does not meet security requirements.' })
  .min(
    PASSWORD_MIN_LENGTH,
    `Password must be between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters.`,
  )
  .max(
    PASSWORD_MAX_LENGTH,
    `Password must be between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters.`,
  )
  .refine(
    value =>
      LETTER_PATTERN.test(value) && DIGIT_PATTERN.test(value) && SPECIAL_CHAR_PATTERN.test(value),
    'Password must include at least 1 letter, 1 number, and 1 special character.',
  );

const loginPasswordSchema = z
  .string({ error: 'Password is required.' })
  .min(1, 'Password is required.')
  .max(PASSWORD_MAX_LENGTH, `Password must be at most ${PASSWORD_MAX_LENGTH} characters.`);

const localeSchema = z.enum(['pt-BR', 'en-US']).optional().default('en-US');

const googleCredentialSchema = z
  .string({ error: 'Google credential is required.' })
  .trim()
  .min(1, 'Google credential is required.')
  .max(GOOGLE_CREDENTIAL_MAX_LENGTH, 'Google credential is invalid.');

const registerSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: strongPasswordSchema,
    confirmPassword: z.string({ error: 'Passwords do not match.' }),
    acceptedTerms: z
      .boolean({ error: 'You must accept the Terms of Use and Privacy Policy.' })
      .refine(value => value === true, 'You must accept the Terms of Use and Privacy Policy.'),
  })
  .refine(data => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

const loginSchema = z.object({
  email: emailSchema,
  password: loginPasswordSchema,
});

const forgotPasswordSchema = z.object({
  email: emailSchema,
  locale: localeSchema,
});

const resetTokenSchema = z.object({
  token: z
    .string({ error: 'Reset token is invalid.' })
    .trim()
    .min(1, 'Reset token is invalid.')
    .max(RESET_TOKEN_MAX_LENGTH, 'Reset token is invalid.'),
});

const resetPasswordSchema = z
  .object({
    token: z
      .string({ error: 'Reset token is invalid.' })
      .trim()
      .min(1, 'Reset token is invalid.')
      .max(RESET_TOKEN_MAX_LENGTH, 'Reset token is invalid.'),
    password: strongPasswordSchema,
    confirmPassword: z.string({ error: 'Passwords do not match.' }),
  })
  .refine(data => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

const updateProfileSchema = z.object({
  name: nameSchema,
});

const updatePasswordSchema = z
  .object({
    password: strongPasswordSchema,
    confirmPassword: z.string({ error: 'Passwords do not match.' }),
  })
  .refine(data => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

const deleteAccountSchema = z.object({
  confirmation: z
    .string({ error: 'Type the confirmation word to delete your account.' })
    .trim()
    .toLowerCase()
    .refine(
      value => value === 'confirmo' || value === 'confirm',
      'Type the confirmation word to delete your account.',
    ),
});

const googleLoginSchema = z.object({
  credential: googleCredentialSchema,
  locale: localeSchema,
});

const googleLinkPreviewSchema = z.object({
  credential: googleCredentialSchema,
});

const googleUnlinkSchema = z.object({
  locale: localeSchema,
});

function parseOrThrow<T>(
  schema: z.ZodType<T>,
  payload: unknown,
  overrides: Record<string, string> = {},
): T {
  const result = schema.safeParse(payload);

  if (result.success) return result.data;

  const firstIssue = result.error.issues[0];
  const fieldKey = String(firstIssue?.path[0] ?? '');

  if (fieldKey === 'credential' && firstIssue?.code === 'too_big')
    throw new ValidationError(
      firstIssue.message || 'Google credential is invalid.',
      'AUTH_GOOGLE_INVALID_CREDENTIAL',
    );

  const code = overrides[fieldKey] ?? FIELD_ERROR_CODE_MAP[fieldKey] ?? 'VALIDATION_ERROR';

  throw new ValidationError(firstIssue?.message ?? 'Invalid input.', code);
}

export interface ValidatedRegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface ValidatedLoginInput {
  email: string;
  password: string;
}

export interface ValidatedForgotPasswordInput {
  email: string;
  locale: SupportedLocale;
}

export interface ValidatedResetPasswordInput {
  token: string;
  password: string;
}

export interface ValidatedGoogleCredentialInput {
  credential: string;
  locale: SupportedLocale;
}

export function validateRegisterInput(payload: unknown): ValidatedRegisterInput {
  const parsed = parseOrThrow(registerSchema, payload);
  return {
    name: parsed.name,
    email: parsed.email,
    password: parsed.password,
  };
}

export function validateLoginInput(payload: unknown): ValidatedLoginInput {
  return parseOrThrow(loginSchema, payload, { password: 'AUTH_PASSWORD_REQUIRED' });
}

export function validateForgotPasswordInput(payload: unknown): ValidatedForgotPasswordInput {
  return parseOrThrow(forgotPasswordSchema, payload);
}

export function validateResetTokenInput(rawToken: unknown): string {
  const parsed = parseOrThrow(resetTokenSchema, { token: rawToken });
  return parsed.token;
}

export function validateResetPasswordInput(payload: unknown): ValidatedResetPasswordInput {
  const parsed = parseOrThrow(resetPasswordSchema, payload);
  return {
    token: parsed.token,
    password: parsed.password,
  };
}

export function validateUpdateProfileInput(payload: unknown): { name: string } {
  return parseOrThrow(updateProfileSchema, payload);
}

export function validateUpdatePasswordInput(payload: unknown): { password: string } {
  const parsed = parseOrThrow(updatePasswordSchema, payload);
  return { password: parsed.password };
}

export function validateDeleteAccountInput(payload: unknown): { confirmation: string } {
  return parseOrThrow(deleteAccountSchema, payload);
}

export function validateGoogleLoginInput(payload: unknown): ValidatedGoogleCredentialInput {
  return parseOrThrow(googleLoginSchema, payload);
}

export function validateGoogleLinkPreviewInput(payload: unknown): { credential: string } {
  return parseOrThrow(googleLinkPreviewSchema, payload);
}

export function validateGoogleLinkInput(payload: unknown): ValidatedGoogleCredentialInput {
  return parseOrThrow(googleLoginSchema, payload);
}

export function validateGoogleUnlinkInput(payload: unknown): { locale: SupportedLocale } {
  return parseOrThrow(googleUnlinkSchema, payload ?? {});
}
