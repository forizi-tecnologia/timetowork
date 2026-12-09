import type { UpdateWorkScheduleRequest, WorkScheduleDto } from '@/types/work';
import { apiClient } from './apiClient';

export const scheduleService = {
  async getSchedule(): Promise<WorkScheduleDto> {
    const response = await apiClient.get<WorkScheduleDto>('/schedule');
    return response.data;
  },

  async updateSchedule(payload: UpdateWorkScheduleRequest): Promise<WorkScheduleDto> {
    const response = await apiClient.put<WorkScheduleDto>('/schedule', payload);
    return response.data;
  },
};
