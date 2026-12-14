export type ScheduleType = 'CONTINUOUS' | 'SPLIT';
export type SnackBreakMode = 'TWO_PERIODS' | 'SINGLE_PERIOD';
export type SnackPeriod = 'MORNING' | 'AFTERNOON';

export interface SnackBreakEntryDto {
  id: string;
  workSessionId: string;
  period: SnackPeriod;
  startTime: string;
  endTime: string | null;
}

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
  snackBreakMode: SnackBreakMode;
  snackBreakMinutes: number;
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
  snackBreakMode: SnackBreakMode;
  snackBreakMinutes: number;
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
  autoEnded?: boolean;
  autoEndConfirmedAt?: string | null;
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

export interface MonthlyReportScheduleDto {
  timezone: string;
  scheduleType: ScheduleType;
  workingDays: number[];
  expectedDailyMinutes: number;
  minLunchMinutes: number;
  minOvertimeMinutes: number;
  minOwedMinutes: number;
}

export interface MonthlyReportDayDto {
  workDate: string;
  startTime: string | null;
  lunchTime: string | null;
  returnTime: string | null;
  endTime: string | null;
  notes: string | null;
  timeOffs: TimeOffEntryDto[];
  morningMinutes: number | null;
  lunchMinutes: number | null;
  afternoonMinutes: number | null;
  timeOffMinutes: number;
  workedMinutes: number | null;
  expectedMinutes: number;
  varianceMinutes: number | null;
  extraMinutes: number;
  owedMinutes: number;
  completed: boolean;
  isWorkingDay: boolean;
}

export interface MonthlyReportSummaryDto {
  completedDays: number;
  recordedDays: number;
  totalMorningMinutes: number;
  totalLunchMinutes: number;
  totalAfternoonMinutes: number;
  totalTimeOffMinutes: number;
  totalWorkedMinutes: number;
  totalExpectedMinutes: number;
  netMinutes: number;
  extraMinutes: number;
  owedMinutes: number;
}

export interface MonthlyReportDto {
  month: string;
  schedule: MonthlyReportScheduleDto;
  summary: MonthlyReportSummaryDto;
  days: MonthlyReportDayDto[];
}
