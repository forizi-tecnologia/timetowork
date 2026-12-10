export type ScheduleType = 'CONTINUOUS' | 'SPLIT';

export interface WorkScheduleDto {
  id: string;
  timezone: string;
  scheduleType: ScheduleType;
  workingDays: number[];
  expectedStartTime: string;
  expectedLunchStart: string | null;
  expectedLunchEnd: string | null;
  expectedEndTime: string;
  expectedDailyMinutes: number;
  minLunchMinutes: number;
  minOvertimeMinutes: number;
  minOwedMinutes: number;
}

export interface UpdateWorkScheduleRequest {
  timezone: string;
  scheduleType: ScheduleType;
  workingDays: number[];
  expectedStartTime: string;
  expectedLunchStart: string | null;
  expectedLunchEnd: string | null;
  expectedEndTime: string;
  expectedDailyMinutes: number;
  minLunchMinutes: number;
  minOvertimeMinutes: number;
  minOwedMinutes: number;
}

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
  month: string;
  completedDays: number;
  totalWorkedMinutes: number;
  totalExpectedMinutes: number;
  netMinutes: number;
  extraMinutes: number;
  owedMinutes: number;
}
