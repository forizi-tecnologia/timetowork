import { ScheduleType, type WorkSchedule } from '@prisma/client';
import {
  DEFAULT_EXPECTED_DAILY_MINUTES,
  DEFAULT_MIN_LUNCH_MINUTES,
  DEFAULT_TOLERANCE_MINUTES,
  formatWorkDate,
} from '../../shared/utils/workTimeRules';
import {
  toTimeOffEntryDto,
  type TimeOffEntryDto,
  type WorkSessionWithTimeOffs,
} from '../sessions/sessions.types';

export const DEFAULT_REPORT_TIMEZONE = 'America/Sao_Paulo';
export const DEFAULT_REPORT_WORKING_DAYS = [1, 2, 3, 4, 5];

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

export interface MonthlyReportDayMetrics {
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

export function toMonthlyReportScheduleDto(
  schedule: WorkSchedule | null,
): MonthlyReportScheduleDto {
  if (!schedule) {
    return {
      timezone: DEFAULT_REPORT_TIMEZONE,
      scheduleType: ScheduleType.SPLIT,
      workingDays: [...DEFAULT_REPORT_WORKING_DAYS],
      expectedDailyMinutes: DEFAULT_EXPECTED_DAILY_MINUTES,
      minLunchMinutes: DEFAULT_MIN_LUNCH_MINUTES,
      minOvertimeMinutes: DEFAULT_TOLERANCE_MINUTES,
      minOwedMinutes: DEFAULT_TOLERANCE_MINUTES,
    };
  }

  return {
    timezone: schedule.timezone,
    scheduleType: schedule.scheduleType,
    workingDays: [...schedule.workingDays],
    expectedDailyMinutes: schedule.expectedDailyMinutes,
    minLunchMinutes: schedule.minLunchMinutes,
    minOvertimeMinutes: schedule.minOvertimeMinutes,
    minOwedMinutes: schedule.minOwedMinutes,
  };
}

export function toMonthlyReportDayDto(
  session: WorkSessionWithTimeOffs,
  metrics: MonthlyReportDayMetrics,
): MonthlyReportDayDto {
  return {
    workDate: formatWorkDate(session.workDate),
    startTime: session.startTime ? session.startTime.toISOString() : null,
    lunchTime: session.lunchTime ? session.lunchTime.toISOString() : null,
    returnTime: session.returnTime ? session.returnTime.toISOString() : null,
    endTime: session.endTime ? session.endTime.toISOString() : null,
    notes: session.notes,
    timeOffs: session.timeOffs.map(toTimeOffEntryDto),
    morningMinutes: metrics.morningMinutes,
    lunchMinutes: metrics.lunchMinutes,
    afternoonMinutes: metrics.afternoonMinutes,
    timeOffMinutes: metrics.timeOffMinutes,
    workedMinutes: metrics.workedMinutes,
    expectedMinutes: metrics.expectedMinutes,
    varianceMinutes: metrics.varianceMinutes,
    extraMinutes: metrics.extraMinutes,
    owedMinutes: metrics.owedMinutes,
    completed: metrics.completed,
    isWorkingDay: metrics.isWorkingDay,
  };
}
