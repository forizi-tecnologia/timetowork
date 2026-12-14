import type {
  AutoEndReconcileResponse,
  SnackBreakEntryDto,
  TimeOffEntryDto,
  UpsertWorkSessionRequest,
  WorkBalanceDto,
  WorkSessionDto,
} from '@/types/work';
import type { WorkEventKey } from '@/utils/timeTracking';
import { apiClient } from './apiClient';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

async function sendActivityBeacon(workDate: string): Promise<void> {
  try {
    await fetch(`${API_BASE_URL}/sessions/${encodeURIComponent(workDate)}/activity`, {
      method: 'POST',
      credentials: 'include',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
  } catch {
    // Silent on page exit so unauthenticated or interrupted requests never surface errors
  }
}

export interface CreateTimeOffPayload {
  startTime: string;
  endTime: string;
  reason?: string;
}

export interface StartSnackBreakPayload {
  startTime?: string;
}

export interface StopSnackBreakPayload {
  endTime?: string;
  delayReason?: string;
}

export interface UpdateSnackBreakPayload {
  startTime: string;
  endTime: string;
  delayReason?: string;
}

export interface SnackBreakMutationResponse {
  snackBreak: SnackBreakEntryDto;
  generatedTimeOff: TimeOffEntryDto | null;
}

export const sessionService = {
  async getByDate(workDate: string): Promise<WorkSessionDto> {
    const response = await apiClient.get<WorkSessionDto>(
      `/sessions/${encodeURIComponent(workDate)}`,
    );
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
    const response = await apiClient.put<WorkSessionDto>(
      `/sessions/${encodeURIComponent(workDate)}`,
      payload,
    );
    return response.data;
  },

  async clearEventCascade(workDate: string, eventKey: WorkEventKey): Promise<WorkSessionDto> {
    const response = await apiClient.delete<WorkSessionDto>(
      `/sessions/${encodeURIComponent(workDate)}/events/${encodeURIComponent(eventKey)}`,
    );
    return response.data;
  },

  async addTimeOff(workDate: string, payload: CreateTimeOffPayload): Promise<TimeOffEntryDto> {
    const response = await apiClient.post<TimeOffEntryDto>(
      `/sessions/${encodeURIComponent(workDate)}/time-off`,
      payload,
    );
    return response.data;
  },

  async updateTimeOff(
    entryId: string,
    payload: CreateTimeOffPayload,
  ): Promise<TimeOffEntryDto> {
    const response = await apiClient.put<TimeOffEntryDto>(
      `/time-off/${encodeURIComponent(entryId)}`,
      payload,
    );
    return response.data;
  },

  async removeTimeOff(entryId: string): Promise<void> {
    await apiClient.delete(`/time-off/${encodeURIComponent(entryId)}`);
  },

  async startSnackBreak(
    workDate: string,
    payload?: StartSnackBreakPayload,
  ): Promise<{ snackBreak: SnackBreakEntryDto }> {
    const response = await apiClient.post<{ snackBreak: SnackBreakEntryDto }>(
      `/sessions/${encodeURIComponent(workDate)}/snack-breaks/start`,
      payload ?? {},
    );
    return response.data;
  },

  async stopSnackBreak(
    workDate: string,
    id: string,
    payload?: StopSnackBreakPayload,
  ): Promise<SnackBreakMutationResponse> {
    const response = await apiClient.post<SnackBreakMutationResponse>(
      `/sessions/${encodeURIComponent(workDate)}/snack-breaks/${encodeURIComponent(id)}/stop`,
      payload ?? {},
    );
    return response.data;
  },

  async updateSnackBreak(
    id: string,
    payload: UpdateSnackBreakPayload,
  ): Promise<SnackBreakMutationResponse> {
    const response = await apiClient.patch<SnackBreakMutationResponse>(
      `/snack-breaks/${encodeURIComponent(id)}`,
      payload,
    );
    return response.data;
  },

  async removeSnackBreak(id: string): Promise<void> {
    await apiClient.delete(`/snack-breaks/${encodeURIComponent(id)}`);
  },

  recordActivityBeacon(workDate: string): void {
    if (typeof fetch === 'undefined') return;

    void sendActivityBeacon(workDate);
  },

  async reconcileAutoEnd(): Promise<AutoEndReconcileResponse> {
    const response = await apiClient.post<AutoEndReconcileResponse>('/sessions/auto-end/reconcile');
    return response.data;
  },

  async confirmAutoEnd(workDate: string): Promise<WorkSessionDto> {
    const response = await apiClient.post<WorkSessionDto>(
      `/sessions/${encodeURIComponent(workDate)}/auto-end/confirm`,
    );
    return response.data;
  },
};
