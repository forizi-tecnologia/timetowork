export type SupportedLocale = 'pt-BR' | 'en-US';

export interface UserDto {
  id: string;
  email: string;
  name: string;
  rules: number;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  acceptedTerms: boolean;
  locale?: SupportedLocale;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface ForgotPasswordPayload {
  email: string;
  locale?: SupportedLocale;
}

export interface ResetPasswordPayload {
  token: string;
  password: string;
  confirmPassword: string;
}

export interface UpdateProfilePayload {
  name: string;
}

export interface ChangePasswordPayload {
  password: string;
  confirmPassword: string;
}

export interface DeleteAccountPayload {
  confirmation: string;
}

export interface AuthResponse {
  user: UserDto;
}

export interface ValidateResetTokenResponse {
  valid: boolean;
}
