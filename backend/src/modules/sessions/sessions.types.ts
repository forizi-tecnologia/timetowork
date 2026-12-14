import type { SnackBreakEntry, SnackPeriod, TimeOffEntry, WorkSession } from '@prisma/client';
import { formatWorkDate } from '../../shared/utils/workTimeRules';

export interface SnackBreakEntryDto {
  id: string;
  workSessionId: string;
  period: SnackPeriod;
  startTime: string;
  endTime: string | null;
}

export interface TimeOffEntryDto {
  id: string;
  workSessionId: string;
  snackBreakEntryId?: string | null;
  startTime: string;
  endTime: string;
  reason: string | null;
}

export interface WorkSessionDto {
  id: string | null;
  workDate: string;
  startTime: string | null;
  lunchTime: string | null;
  returnTime: string | null;
  endTime: string | null;
  notes: string | null;
  autoEnded: boolean;
  autoEndConfirmedAt: string | null;
  timeOffs: TimeOffEntryDto[];
  snackBreaks: SnackBreakEntryDto[];
}

export interface AutoEndReconcileResponse {
  pendingConfirmations: WorkSessionDto[];
}

export interface UpsertWorkSessionRequest {
  startTime?: string | null;
  lunchTime?: string | null;
  returnTime?: string | null;
  endTime?: string | null;
  notes?: string | null;
}

export interface WorkBalanceDto {
  month: string;
  completedDays: number;
  totalWorkedMinutes: number;
  totalExpectedMinutes: number;
  netMinutes: number;
  extraMinutes: number;
  owedMinutes: number;
}

export type WorkSessionWithTimeOffs = WorkSession & {
  timeOffs: TimeOffEntry[];
  snackBreaks?: SnackBreakEntry[];
};

export function toSnackBreakEntryDto(entry: SnackBreakEntry): SnackBreakEntryDto {
  return {
    id: entry.id,
    workSessionId: entry.workSessionId,
    period: entry.period,
    startTime: entry.startTime.toISOString(),
    endTime: entry.endTime ? entry.endTime.toISOString() : null,
  };
}

export function toTimeOffEntryDto(entry: TimeOffEntry): TimeOffEntryDto {
  return {
    id: entry.id,
    workSessionId: entry.workSessionId,
    snackBreakEntryId: entry.snackBreakEntryId ?? null,
    startTime: entry.startTime.toISOString(),
    endTime: entry.endTime.toISOString(),
    reason: entry.reason,
  };
}

export function toWorkSessionDto(session: WorkSessionWithTimeOffs): WorkSessionDto {
  return {
    id: session.id,
    workDate: formatWorkDate(session.workDate),
    startTime: session.startTime ? session.startTime.toISOString() : null,
    lunchTime: session.lunchTime ? session.lunchTime.toISOString() : null,
    returnTime: session.returnTime ? session.returnTime.toISOString() : null,
    endTime: session.endTime ? session.endTime.toISOString() : null,
    notes: session.notes,
    autoEnded: session.autoEnded,
    autoEndConfirmedAt: session.autoEndConfirmedAt ? session.autoEndConfirmedAt.toISOString() : null,
    timeOffs: session.timeOffs.map(toTimeOffEntryDto),
    snackBreaks: (session.snackBreaks ?? []).map(toSnackBreakEntryDto),
  };
}

export function emptyWorkSessionDto(workDate: string): WorkSessionDto {
  return {
    id: null,
    workDate,
    startTime: null,
    lunchTime: null,
    returnTime: null,
    endTime: null,
    notes: null,
    autoEnded: false,
    autoEndConfirmedAt: null,
    timeOffs: [],
    snackBreaks: [],
  };
}
