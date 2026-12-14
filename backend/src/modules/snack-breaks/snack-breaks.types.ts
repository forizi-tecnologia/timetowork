import type { SnackBreakEntryDto, TimeOffEntryDto } from '../sessions/sessions.types';

export interface StartSnackBreakRequest {
  startTime?: string;
}

export interface StopSnackBreakRequest {
  stopTime?: string;
  endTime?: string;
  reason?: string | null;
  delayReason?: string | null;
}

export interface UpdateSnackBreakRequest {
  startTime?: string;
  endTime?: string;
  reason?: string | null;
  delayReason?: string | null;
}

export interface StartSnackBreakResponse {
  snackBreak: SnackBreakEntryDto;
}

export interface SnackBreakMutationResponse {
  snackBreak: SnackBreakEntryDto;
  generatedTimeOff: TimeOffEntryDto | null;
}
