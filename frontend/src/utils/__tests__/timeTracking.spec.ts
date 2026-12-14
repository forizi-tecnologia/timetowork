import { describe, expect, it } from 'vitest';
import { ptBR } from '@/locales/pt-BR';
import {
  calculateDailySummary,
  calculateExpectedFinish,
  calculateLiveWorkProgress,
  calculateSnackMinutes,
  clearWorkEventAndFollowing,
  formatCountdownMMSS,
  formatDisplayTime,
  formatLongWorkDate,
  formatWorkDateDDMMYYYY,
  getEventsToClear,
  getNextPendingEvent,
  getSnackBreakStartBlockReason,
  validateTimeOffEntry,
  validateWorkEvents,
  type LocalSnackBreakEntry,
  type WorkDayEvents,
} from '../timeTracking';

describe('timeTracking utils', () => {
  describe('validateWorkEvents', () => {
    it('should allow valid partial workdays', () => {
      const partial: WorkDayEvents = {
        start: '08:30',
        lunch: '12:30',
        return: null,
        end: null,
      };

      expect(validateWorkEvents(partial)).toBeNull();
    });

    it('should reject start time later than or equal to lunch time', () => {
      const invalid: WorkDayEvents = {
        start: '12:30',
        lunch: '12:00',
        return: null,
        end: null,
      };

      expect(validateWorkEvents(invalid)).toBe('Start time must be earlier than lunch time.');
    });

    it('should reject lunch shorter than configured minimum duration', () => {
      const invalid: WorkDayEvents = {
        start: '08:30',
        lunch: '12:00',
        return: '12:45',
        end: null,
      };

      expect(validateWorkEvents(invalid, 60)).toBe('Lunch duration must be at least 1h.');
    });

    it('should support localized validation messages when provided', () => {
      const invalid: WorkDayEvents = {
        start: '12:30',
        lunch: '12:00',
        return: null,
        end: null,
      };

      expect(validateWorkEvents(invalid, 60, ptBR.dashboard.validation, ptBR.dashboard.steps)).toBe(
        ptBR.dashboard.validation.startBeforeLunch,
      );
    });
  });

  describe('validateTimeOffEntry', () => {
    const baseEvents: WorkDayEvents = {
      start: '08:30',
      lunch: '12:00',
      return: '13:00',
      end: '17:30',
    };

    it('should reject time off overlapping lunch break', () => {
      const result = validateTimeOffEntry(
        { start: '11:45', end: '12:15' },
        baseEvents,
        [],
      );

      expect(result).toBe('Time off cannot overlap with lunch break.');
    });

    it('should reject overlapping time off entries', () => {
      const result = validateTimeOffEntry(
        { start: '15:15', end: '16:00' },
        baseEvents,
        [{ id: '1', start: '15:00', end: '15:30' }],
      );

      expect(result).toBe('Time off overlaps with an existing time off entry.');
    });

    it('should accept valid afternoon time off', () => {
      const result = validateTimeOffEntry(
        { start: '15:00', end: '15:30' },
        baseEvents,
        [],
      );

      expect(result).toBeNull();
    });

    it('should support localized time-off validation messages when provided', () => {
      const result = validateTimeOffEntry(
        { start: '11:45', end: '12:15' },
        baseEvents,
        [],
        ptBR.dashboard.validation,
      );

      expect(result).toBe(ptBR.dashboard.validation.timeOffOverlapLunch);
    });
  });

  describe('calculateExpectedFinish & formatting', () => {
    it('should return null until Start, Lunch, and Return are all registered', () => {
      expect(
        calculateExpectedFinish({ start: '09:00', lunch: null, return: null, end: null }, []),
      ).toBeNull();
      expect(
        calculateExpectedFinish({ start: '09:00', lunch: '12:00', return: null, end: null }, []),
      ).toBeNull();
    });

    it('should shift expected finish by lunch and time off durations once first three events exist', () => {
      const events: WorkDayEvents = {
        start: '09:00',
        lunch: '12:30',
        return: '13:45',
        end: null,
      };

      const finish = calculateExpectedFinish(
        events,
        [{ id: '1', start: '15:00', end: '15:30' }],
        480,
        60,
      );

      expect(finish).toBe('18:45');
    });

    it('should return null for expected finish once end time is registered', () => {
      const finished: WorkDayEvents = {
        start: '08:30',
        lunch: '12:00',
        return: '13:00',
        end: '17:30',
      };

      expect(calculateExpectedFinish(finished, [])).toBeNull();
    });

    it('should format times in both 24h and 12h modes', () => {
      expect(formatDisplayTime('17:30', '24h')).toBe('17:30');
      expect(formatDisplayTime('17:30', '12h')).toBe('05:30 PM');
      expect(formatDisplayTime('00:15', '12h')).toBe('12:15 AM');
      expect(formatDisplayTime(null, '12h')).toBe('--:--');
    });

    it('should identify and cascade-clear subsequent events', () => {
      const full: WorkDayEvents = {
        start: '08:30',
        lunch: '12:00',
        return: '13:00',
        end: '17:30',
      };

      expect(getEventsToClear(full, 'return')).toEqual(['return', 'end']);
      expect(clearWorkEventAndFollowing(full, 'return')).toEqual({
        start: '08:30',
        lunch: '12:00',
        return: null,
        end: null,
      });
    });

    it('should compute morning, lunch, afternoon, worked total, and daily extra/owed with tolerance', () => {
      const events: WorkDayEvents = {
        start: '08:30',
        lunch: '12:00',
        return: '13:00',
        end: '17:50',
      };
      const timeOffs = [{ id: '1', start: '15:00', end: '15:30' }];

      const summary = calculateDailySummary(events, timeOffs, '2026-12-09', {
        expectedDailyMinutes: 480,
        workingDays: [1, 2, 3, 4, 5],
        minOvertimeMinutes: 12,
        minOwedMinutes: 12,
      });

      expect(summary).toEqual({
        morningMinutes: 210,
        lunchMinutes: 60,
        afternoonMinutes: 260,
        snackMinutes: 0,
        timeOffMinutes: 30,
        workedMinutes: 470,
        extraMinutes: 0,
        owedMinutes: 0,
        nonWorkingDay: false,
      });

      const overtimeSummary = calculateDailySummary(
        { ...events, end: '18:15' },
        timeOffs,
        '2026-12-09',
        { expectedDailyMinutes: 480, minOvertimeMinutes: 12, minOwedMinutes: 12 },
      );

      expect(overtimeSummary.workedMinutes).toBe(495);
      expect(overtimeSummary.extraMinutes).toBe(15);
      expect(overtimeSummary.owedMinutes).toBe(0);
      expect(overtimeSummary.nonWorkingDay).toBe(false);

      const weekendSummary = calculateDailySummary(
        { start: '07:30', lunch: '13:00', return: '14:00', end: '18:00' },
        [],
        '2026-12-12',
        { expectedDailyMinutes: 480, workingDays: [1, 2, 3, 4, 5] },
      );

      expect(weekendSummary.workedMinutes).toBe(570);
      expect(weekendSummary.extraMinutes).toBe(570);
      expect(weekendSummary.nonWorkingDay).toBe(true);
    });
  });

  describe('getNextPendingEvent', () => {
    it('should return the next missing step in sequence and null when End is recorded', () => {
      expect(getNextPendingEvent({ start: null, lunch: null, return: null, end: null })).toBe('start');
      expect(getNextPendingEvent({ start: '08:00', lunch: null, return: null, end: null })).toBe('lunch');
      expect(getNextPendingEvent({ start: '08:00', lunch: '12:00', return: null, end: null })).toBe('return');
      expect(getNextPendingEvent({ start: '08:00', lunch: '12:00', return: '13:00', end: null })).toBe('end');
      expect(getNextPendingEvent({ start: '08:00', lunch: '12:00', return: '13:00', end: '17:00' })).toBeNull();
    });
  });

  describe('formatLongWorkDate', () => {
    it('should format work date in pt-BR and en-US with capitalized weekday', () => {
      expect(formatLongWorkDate('2026-12-11', 'en-US')).toMatch(/^Friday, December 11, 2026$/);
      expect(formatLongWorkDate('2026-12-11', 'pt-BR')).toMatch(/^Sexta-feira, 11 de dezembro de 2026$/i);
    });
  });

  describe('formatWorkDateDDMMYYYY', () => {
    it('should format YYYY-MM-DD workDate as DD/MM/YYYY', () => {
      expect(formatWorkDateDDMMYYYY('2026-12-11')).toBe('11/12/2026');
      expect(formatWorkDateDDMMYYYY('2026-01-05')).toBe('05/01/2026');
    });
  });

  describe('calculateLiveWorkProgress', () => {
    it('should track morning progress live and pause when time off is active', () => {
      const events: WorkDayEvents = { start: '08:00', lunch: null, return: null, end: null };

      const working = calculateLiveWorkProgress(events, [], '2026-12-11', {
        nowHHMM: '10:30',
        today: true,
        expectedDailyMinutes: 480,
      });

      expect(working.phase).toBe('working_morning');
      expect(working.nextStep).toBe('lunch');
      expect(working.workedMinutes).toBe(150);
      expect(working.morningElapsedMinutes).toBe(150);
      expect(working.progressPercent).toBe(31);

      const paused = calculateLiveWorkProgress(events, [], '2026-12-11', {
        nowHHMM: '10:30',
        today: true,
        expectedDailyMinutes: 480,
        activeTimeOffStart: '10:00',
      });

      expect(paused.phase).toBe('on_time_off');
      expect(paused.workedMinutes).toBe(120);
    });

    it('should freeze worked minutes during lunch and accumulate afternoon minus time offs', () => {
      const onLunch = calculateLiveWorkProgress(
        { start: '08:00', lunch: '12:00', return: null, end: null },
        [],
        '2026-12-11',
        { nowHHMM: '12:40', today: true, expectedDailyMinutes: 480 },
      );

      expect(onLunch.phase).toBe('on_lunch');
      expect(onLunch.workedMinutes).toBe(240);
      expect(onLunch.lunchElapsedMinutes).toBe(40);

      const afternoon = calculateLiveWorkProgress(
        { start: '08:00', lunch: '12:00', return: '13:00', end: null },
        [{ id: '1', start: '14:00', end: '14:15' }],
        '2026-12-11',
        { nowHHMM: '15:30', today: true, expectedDailyMinutes: 480 },
      );

      expect(afternoon.phase).toBe('working_afternoon');
      expect(afternoon.afternoonElapsedMinutes).toBe(135);
      expect(afternoon.workedMinutes).toBe(375);
      expect(afternoon.progressPercent).toBe(78);
    });

    it('should return completed totals when End is recorded or static totals on past dates', () => {
      const completed = calculateLiveWorkProgress(
        { start: '08:00', lunch: '12:00', return: '13:00', end: '17:00' },
        [],
        '2026-12-11',
        { nowHHMM: '19:00', today: true, expectedDailyMinutes: 480 },
      );

      expect(completed.phase).toBe('completed');
      expect(completed.nextStep).toBeNull();
      expect(completed.workedMinutes).toBe(480);
      expect(completed.progressPercent).toBe(100);

      const pastIncomplete = calculateLiveWorkProgress(
        { start: '08:00', lunch: '12:00', return: '13:00', end: null },
        [],
        '2026-12-01',
        { nowHHMM: '18:00', today: false, expectedDailyMinutes: 480 },
      );

      expect(pastIncomplete.phase).toBe('working_afternoon');
      expect(pastIncomplete.workedMinutes).toBe(240);
      expect(pastIncomplete.afternoonElapsedMinutes).toBeNull();
    });
  });

  describe('snack break helpers', () => {
    const sampleSnacks: LocalSnackBreakEntry[] = [
      {
        id: 'sb-1',
        period: 'MORNING',
        start: '10:00',
        end: '10:15',
        startIso: '2026-12-13T10:00:00.000Z',
        endIso: '2026-12-13T10:15:00.000Z',
      },
      {
        id: 'sb-2',
        period: 'AFTERNOON',
        start: '15:30',
        end: '15:42',
        startIso: '2026-12-13T15:30:00.000Z',
        endIso: '2026-12-13T15:42:00.000Z',
      },
      {
        id: 'sb-active',
        period: 'AFTERNOON',
        start: '16:00',
        end: null,
        startIso: '2026-12-13T16:00:00.000Z',
        endIso: null,
      },
    ];

    it('should sum only completed snack break durations in calculateSnackMinutes and DailySummary', () => {
      expect(calculateSnackMinutes([])).toBe(0);
      expect(calculateSnackMinutes(sampleSnacks)).toBe(27);

      const summary = calculateDailySummary(
        { start: '08:30', lunch: '12:00', return: '13:00', end: '17:30' },
        [],
        '2026-12-13',
        {},
        sampleSnacks.slice(0, 2),
      );
      expect(summary.snackMinutes).toBe(27);
      expect(summary.workedMinutes).toBe(480);
    });

    it('should format positive, zero, and negative countdown seconds in MM:SS', () => {
      expect(formatCountdownMMSS(900)).toBe('15:00');
      expect(formatCountdownMMSS(895)).toBe('14:55');
      expect(formatCountdownMMSS(0)).toBe('00:00');
      expect(formatCountdownMMSS(-1)).toBe('-00:01');
      expect(formatCountdownMMSS(-75)).toBe('-01:15');
    });

    it('should evaluate start block reasons based on workday state and schedule mode', () => {
      const morningEvents: WorkDayEvents = { start: '08:30', lunch: null, return: null, end: null };
      const lunchEvents: WorkDayEvents = { start: '08:30', lunch: '12:00', return: null, end: null };
      const afternoonEvents: WorkDayEvents = { start: '08:30', lunch: '12:00', return: '13:00', end: null };
      const endedEvents: WorkDayEvents = { start: '08:30', lunch: '12:00', return: '13:00', end: '17:30' };

      expect(getSnackBreakStartBlockReason(morningEvents, [], 'TWO_PERIODS', 15, true)).toBe('locked');
      expect(getSnackBreakStartBlockReason(morningEvents, [], 'TWO_PERIODS', 0, false)).toBe('zero_allowance');
      expect(
        getSnackBreakStartBlockReason({ start: null, lunch: null, return: null, end: null }, [], 'TWO_PERIODS', 15, false),
      ).toBe('workday_not_started');
      expect(getSnackBreakStartBlockReason(endedEvents, [], 'TWO_PERIODS', 15, false)).toBe('workday_ended');
      expect(getSnackBreakStartBlockReason(lunchEvents, [], 'TWO_PERIODS', 15, false)).toBe('on_lunch');
      expect(getSnackBreakStartBlockReason(morningEvents, [], 'TWO_PERIODS', 15, false)).toBeNull();
      expect(
        getSnackBreakStartBlockReason(morningEvents, [sampleSnacks[0]], 'TWO_PERIODS', 15, false),
      ).toBe('morning_used');
      expect(
        getSnackBreakStartBlockReason(afternoonEvents, [sampleSnacks[0]], 'TWO_PERIODS', 15, false),
      ).toBeNull();
      expect(
        getSnackBreakStartBlockReason(afternoonEvents, [sampleSnacks[0]], 'SINGLE_PERIOD', 15, false),
      ).toBe('limit_reached');
    });
  });
});
