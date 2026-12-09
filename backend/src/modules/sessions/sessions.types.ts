import type { TimeOffEntry, WorkSession } from '@prisma/client';
import { formatWorkDate } from '../../shared/utils/workTimeRules';

export interface TimeOffEntryDto {
  id: string;
  workSessionId: string;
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
  timeOffs: TimeOffEntryDto[];
}

export interface UpsertWorkSessionRequest {
  startTime?: string | null;
  lunchTime?: string | null;
  returnTime?: string | null;
  endTime?: string | null;
  notes?: string | null;
}

export interface WorkBalanceDto {
  untilDate: string;
  completedDays: number;
  totalWorkedMinutes: number;
  totalExpectedMinutes: number;
  netMinutes: number;
  extraMinutes: number;
  owedMinutes: number;
}

export type WorkSessionWithTimeOffs = WorkSession & { timeOffs: TimeOffEntry[] };

export function toTimeOffEntryDto(entry: TimeOffEntry): TimeOffEntryDto {
  return {
    id: entry.id,
    workSessionId: entry.workSessionId,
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
    timeOffs: session.timeOffs.map(toTimeOffEntryDto),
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
    timeOffs: [],
  };
}
