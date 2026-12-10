import type { User } from '@prisma/client';
import type { SupportedLocale } from '../../shared/email/email.types';

export interface UserDto {
  id: string;
  email: string;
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

export function toUserDto(user: User): UserDto {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    rules: user.rules,
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
    createdAt: user.createdAt.toISOString(),
  };
}
