import {
  calculateDayAdjustedBalanceMinutes,
  getIsoWeekday,
  parseMonthRange,
} from '../../shared/utils/workTimeRules';
import type { IWorkScheduleRepository } from '../schedules/schedules.repository';
import type { IWorkSessionRepository } from '../sessions/sessions.repository';
import type { WorkSessionWithTimeOffs } from '../sessions/sessions.types';
import {
  toMonthlyReportDayDto,
  toMonthlyReportScheduleDto,
  type MonthlyReportDayDto,
  type MonthlyReportDto,
  type MonthlyReportScheduleDto,
  type MonthlyReportSummaryDto,
} from './reports.types';

const MS_PER_MINUTE = 60_000;

export class ReportsService {
  constructor(
    private readonly sessionRepository: IWorkSessionRepository,
    private readonly scheduleRepository: IWorkScheduleRepository,
  ) {}

  async getMonthlyReport(userId: string, rawMonth: string): Promise<MonthlyReportDto> {
    const { month, startDate, endDate } = parseMonthRange(rawMonth);
    const [schedule, sessions] = await Promise.all([
      this.scheduleRepository.findByUserId(userId),
      this.sessionRepository.findAllInRange(userId, startDate, endDate),
    ]);

    const scheduleDto = toMonthlyReportScheduleDto(schedule);
    const days = sessions.map(session => this.buildDayReport(session, scheduleDto));
    const summary = this.buildSummary(days);

    return {
      month,
      schedule: scheduleDto,
      summary,
      days,
    };
  }

  private buildDayReport(
    session: WorkSessionWithTimeOffs,
    schedule: MonthlyReportScheduleDto,
  ): MonthlyReportDayDto {
    const completed = Boolean(session.startTime && session.endTime);
    const lunchBoundaryMs = session.lunchTime ? session.lunchTime.getTime() : null;
    const returnBoundaryMs = session.returnTime ? session.returnTime.getTime() : null;

    let morningTimeOffMs = 0;
    let afternoonTimeOffMs = 0;
    let totalTimeOffMs = 0;

    for (const entry of session.timeOffs) {
      const durationMs = Math.max(0, entry.endTime.getTime() - entry.startTime.getTime());
      totalTimeOffMs += durationMs;

      if (lunchBoundaryMs !== null && entry.endTime.getTime() <= lunchBoundaryMs)
        morningTimeOffMs += durationMs;

      if (returnBoundaryMs !== null && entry.startTime.getTime() >= returnBoundaryMs)
        afternoonTimeOffMs += durationMs;
    }

    const morningMinutes =
      session.startTime && session.lunchTime
        ? Math.max(
            0,
            Math.round(
              (session.lunchTime.getTime() - session.startTime.getTime() - morningTimeOffMs) /
                MS_PER_MINUTE,
            ),
          )
        : null;

    const lunchMinutes =
      session.lunchTime && session.returnTime
        ? Math.max(
            0,
            Math.round((session.returnTime.getTime() - session.lunchTime.getTime()) / MS_PER_MINUTE),
          )
        : null;

    const afternoonMinutes =
      session.returnTime && session.endTime
        ? Math.max(
            0,
            Math.round(
              (session.endTime.getTime() - session.returnTime.getTime() - afternoonTimeOffMs) /
                MS_PER_MINUTE,
            ),
          )
        : null;

    const timeOffMinutes = Math.round(totalTimeOffMs / MS_PER_MINUTE);
    let workedMinutes: number | null = null;

    if (session.startTime && session.endTime) {
      const grossMs = Math.max(0, session.endTime.getTime() - session.startTime.getTime());
      const lunchMs =
        session.lunchTime && session.returnTime
          ? Math.max(0, session.returnTime.getTime() - session.lunchTime.getTime())
          : 0;
      workedMinutes = Math.max(
        0,
        Math.round((grossMs - lunchMs - totalTimeOffMs) / MS_PER_MINUTE),
      );
    }

    const isWorkingDay = schedule.workingDays.includes(getIsoWeekday(session.workDate));
    const expectedMinutes = isWorkingDay ? schedule.expectedDailyMinutes : 0;
    const varianceMinutes =
      completed && workedMinutes !== null ? workedMinutes - expectedMinutes : null;

    let extraMinutes = 0;
    let owedMinutes = 0;

    if (completed && workedMinutes !== null) {
      const adjusted = calculateDayAdjustedBalanceMinutes(
        workedMinutes,
        expectedMinutes,
        schedule.minOvertimeMinutes,
        schedule.minOwedMinutes,
      );
      extraMinutes = adjusted > 0 ? adjusted : 0;
      owedMinutes = adjusted < 0 ? Math.abs(adjusted) : 0;
    }

    return toMonthlyReportDayDto(session, {
      morningMinutes,
      lunchMinutes,
      afternoonMinutes,
      timeOffMinutes,
      workedMinutes,
      expectedMinutes,
      varianceMinutes,
      extraMinutes,
      owedMinutes,
      completed,
      isWorkingDay,
    });
  }

  private buildSummary(days: MonthlyReportDayDto[]): MonthlyReportSummaryDto {
    let completedDays = 0;
    let totalMorningMinutes = 0;
    let totalLunchMinutes = 0;
    let totalAfternoonMinutes = 0;
    let totalTimeOffMinutes = 0;
    let totalWorkedMinutes = 0;
    let totalExpectedMinutes = 0;
    let netMinutes = 0;

    for (const day of days) {
      if (day.morningMinutes !== null)
        totalMorningMinutes += day.morningMinutes;

      if (day.lunchMinutes !== null)
        totalLunchMinutes += day.lunchMinutes;

      if (day.afternoonMinutes !== null)
        totalAfternoonMinutes += day.afternoonMinutes;

      totalTimeOffMinutes += day.timeOffMinutes;

      if (!day.completed) continue;

      completedDays += 1;
      totalWorkedMinutes += day.workedMinutes ?? 0;
      totalExpectedMinutes += day.expectedMinutes;
      netMinutes += day.extraMinutes - day.owedMinutes;
    }

    return {
      completedDays,
      recordedDays: days.length,
      totalMorningMinutes,
      totalLunchMinutes,
      totalAfternoonMinutes,
      totalTimeOffMinutes,
      totalWorkedMinutes,
      totalExpectedMinutes,
      netMinutes,
      extraMinutes: netMinutes > 0 ? netMinutes : 0,
      owedMinutes: netMinutes < 0 ? Math.abs(netMinutes) : 0,
    };
  }
}
