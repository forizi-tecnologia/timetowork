import type { User, UserExternalLogin } from '@prisma/client';
import type { SupportedLocale } from '../../shared/email/email.types';

export const GOOGLE_PROVIDER = 'google';

export type UserWithExternalLogins = User & {
  externalLogins?: UserExternalLogin[];
};

export interface UserDto {
  id: string;
  email: string;
  secondaryEmail: string | null;
  hasPassword: boolean;
  googleLinked: boolean;
  googleEmail: string | null;
  name: string;
  rules: number;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AuthResult {
  user: UserDto;
  rawSessionToken: string;
  expiresAt: Date;
}

export interface GoogleConfigDto {
  enabled: boolean;
  clientId: string | null;
}

export interface GoogleNonceDto {
  nonce: string;
  clientId: string;
}

export interface GoogleLinkPreviewDto {
  googleEmail: string;
  emailWillChange: boolean;
  currentEmail: string;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  acceptedTerms: boolean;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface ForgotPasswordRequest {
  email: string;
  locale?: SupportedLocale;
}

export interface ResetPasswordRequest {
  token: string;
  password: string;
  confirmPassword: string;
}

export interface UpdateProfileRequest {
  name: string;
}

export interface UpdatePasswordRequest {
  password: string;
  confirmPassword: string;
}

export interface DeleteAccountRequest {
  confirmation: string;
}

export interface ActiveSessionRecord {
  id: string;
  userId: string;
  expiresAt: Date;
  user: User;
}

export function resolveGoogleExternalLogin(
  user: UserWithExternalLogins,
): UserExternalLogin | null {
  return user.externalLogins?.find(login => login.provider === GOOGLE_PROVIDER) ?? null;
}

export function toUserDto(
  user: UserWithExternalLogins,
  googleLogin?: UserExternalLogin | null,
): UserDto {
  const resolvedGoogleLogin =
    googleLogin !== undefined ? googleLogin : resolveGoogleExternalLogin(user);

  return {
    id: user.id,
    email: user.email,
    secondaryEmail: user.secondaryEmail ?? null,
    hasPassword: user.hasPassword,
    googleLinked: Boolean(resolvedGoogleLogin),
    googleEmail: resolvedGoogleLogin ? resolvedGoogleLogin.email : null,
    name: user.name,
    rules: user.rules,
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
    createdAt: user.createdAt.toISOString(),
  };
}
