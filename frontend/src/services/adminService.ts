import type {
  AdminErrorLogDto,
  AdminErrorLogsResponse,
  AdminUserDto,
  AdminUsersResponse,
  ErrorLogFilterParams,
} from '@/types/admin';
import { apiClient } from './apiClient';

export const adminService = {
  async getUsers(): Promise<AdminUserDto[]> {
    const response = await apiClient.get<AdminUsersResponse>('/admin/users');
    return response.data.users;
  },

  async deleteUser(userId: string, confirmation: string): Promise<void> {
    await apiClient.delete(`/admin/users/${encodeURIComponent(userId)}`, {
      data: { confirmation },
    });
  },

  async getErrorLogs(params?: ErrorLogFilterParams): Promise<AdminErrorLogDto[]> {
    const response = await apiClient.get<AdminErrorLogsResponse>('/admin/error-logs', {
      params,
    });
    return response.data.logs;
  },
};
