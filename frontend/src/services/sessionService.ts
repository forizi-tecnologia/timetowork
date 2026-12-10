import type {
  TimeOffEntryDto,
  UpsertWorkSessionRequest,
  WorkBalanceDto,
  WorkSessionDto,
} from '@/types/work';
import type { WorkEventKey } from '@/utils/timeTracking';
import { apiClient } from './apiClient';

export interface CreateTimeOffPayload {
  startTime: string;
  endTime: string;
  reason?: string;
}

export const sessionService = {
  async getByDate(workDate: string): Promise<WorkSessionDto> {
    const response = await apiClient.get<WorkSessionDto>(`/sessions/${workDate}`);
    return response.data;
  },

  async getBalance(month: string): Promise<WorkBalanceDto> {
    const response = await apiClient.get<WorkBalanceDto>('/sessions/balance', {
      params: { month },
    });
    return response.data;
  },

  async upsertByDate(
    workDate: string,
    payload: UpsertWorkSessionRequest,
  ): Promise<WorkSessionDto> {
    const response = await apiClient.put<WorkSessionDto>(`/sessions/${workDate}`, payload);
    return response.data;
  },

  async clearEventCascade(workDate: string, eventKey: WorkEventKey): Promise<WorkSessionDto> {
    const response = await apiClient.delete<WorkSessionDto>(
      `/sessions/${workDate}/events/${eventKey}`,
    );
    return response.data;
  },

  async addTimeOff(workDate: string, payload: CreateTimeOffPayload): Promise<TimeOffEntryDto> {
    const response = await apiClient.post<TimeOffEntryDto>(
      `/sessions/${workDate}/time-off`,
      payload,
    );
    return response.data;
  },

  async updateTimeOff(
    entryId: string,
    payload: CreateTimeOffPayload,
  ): Promise<TimeOffEntryDto> {
    const response = await apiClient.put<TimeOffEntryDto>(`/time-off/${entryId}`, payload);
    return response.data;
  },

  async removeTimeOff(entryId: string): Promise<void> {
    await apiClient.delete(`/time-off/${entryId}`);
  },
};
