import type { HealthStatus } from '@/types/common';
import { apiClient } from './apiClient';

export const healthService = {
  async getHealth(): Promise<HealthStatus> {
    const response = await apiClient.get<HealthStatus>('/health');
    return response.data;
  },
};
