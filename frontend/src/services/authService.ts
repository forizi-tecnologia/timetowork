import type {
  AuthResponse,
  ChangePasswordPayload,
  DeleteAccountPayload,
  ForgotPasswordPayload,
  LoginPayload,
  RegisterPayload,
  ResetPasswordPayload,
  UpdateProfilePayload,
  UserDto,
  ValidateResetTokenResponse,
} from '@/types/auth';
import { apiClient } from './apiClient';

export const authService = {
  async getMe(): Promise<UserDto> {
    const response = await apiClient.get<AuthResponse>('/auth/me');
    return response.data.user;
  },

  async login(payload: LoginPayload): Promise<UserDto> {
    const response = await apiClient.post<AuthResponse>('/auth/login', payload);
    return response.data.user;
  },

  async register(payload: RegisterPayload): Promise<UserDto> {
    const response = await apiClient.post<AuthResponse>('/auth/register', payload);
    return response.data.user;
  },

  async logout(): Promise<void> {
    await apiClient.post('/auth/logout');
  },

  async forgotPassword(payload: ForgotPasswordPayload): Promise<void> {
    await apiClient.post('/auth/forgot-password', payload);
  },

  async validateResetToken(token: string): Promise<ValidateResetTokenResponse> {
    const response = await apiClient.get<ValidateResetTokenResponse>(
      '/auth/reset-password/validate',
      { params: { token } },
    );
    return response.data;
  },

  async resetPassword(payload: ResetPasswordPayload): Promise<UserDto> {
    const response = await apiClient.post<AuthResponse>('/auth/reset-password', payload);
    return response.data.user;
  },

  async updateProfile(payload: UpdateProfilePayload): Promise<UserDto> {
    const response = await apiClient.patch<AuthResponse>('/auth/profile', payload);
    return response.data.user;
  },

  async changePassword(payload: ChangePasswordPayload): Promise<UserDto> {
    const response = await apiClient.patch<AuthResponse>('/auth/password', payload);
    return response.data.user;
  },

  async deleteAccount(payload: DeleteAccountPayload): Promise<void> {
    await apiClient.delete('/auth/account', { data: payload });
  },
};
