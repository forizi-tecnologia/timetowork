import type { ScheduleType, SnackBreakMode, WorkSchedule } from '@prisma/client';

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
  snackBreakMode: SnackBreakMode;
  snackBreakMinutes: number;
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
  snackBreakMode: SnackBreakMode;
  snackBreakMinutes: number;
  minOvertimeMinutes: number;
  minOwedMinutes: number;
}

export function toWorkScheduleDto(schedule: WorkSchedule): WorkScheduleDto {
  return {
    id: schedule.id,
    timezone: schedule.timezone,
    scheduleType: schedule.scheduleType,
    workingDays: schedule.workingDays,
    expectedStartTime: schedule.expectedStartTime,
    expectedLunchStart: schedule.expectedLunchStart,
    expectedLunchEnd: schedule.expectedLunchEnd,
    expectedEndTime: schedule.expectedEndTime,
    expectedDailyMinutes: schedule.expectedDailyMinutes,
    minLunchMinutes: schedule.minLunchMinutes,
    snackBreakMode: schedule.snackBreakMode,
    snackBreakMinutes: schedule.snackBreakMinutes,
    minOvertimeMinutes: schedule.minOvertimeMinutes,
    minOwedMinutes: schedule.minOwedMinutes,
  };
}
