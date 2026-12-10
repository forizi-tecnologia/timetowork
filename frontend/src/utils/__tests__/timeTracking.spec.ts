import { describe, expect, it } from 'vitest';
import { ptBR } from '@/locales/pt-BR';
import {
  calculateDailySummary,
  calculateExpectedFinish,
  clearWorkEventAndFollowing,
  formatDisplayTime,
  getEventsToClear,
  validateTimeOffEntry,
  validateWorkEvents,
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
        timeOffMinutes: 30,
        workedMinutes: 470,
        extraMinutes: 0,
        owedMinutes: 0,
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
    });
  });
});
