import { ValidationError } from '../shared/errors/AppError';
import {
  calculateDayAdjustedBalanceMinutes,
  calculateWorkedMinutes,
  diffEpochMinutes,
  parseMonthRange,
  parseOptionalTimestamp,
  parseRequiredTimestamp,
  parseWorkDate,
  toEpochMinutes,
  validateChronologicalEvents,
  validateTimeOffBounds,
} from '../shared/utils/workTimeRules';

describe('workTimeRules', () => {
  describe('parseWorkDate', () => {
    it('should parse valid YYYY-MM-DD dates into UTC midnight', () => {
      const parsed = parseWorkDate('2026-12-09');
      expect(parsed.toISOString()).toBe('2026-12-09T00:00:00.000Z');
    });

    it('should reject invalid calendar dates', () => {
      expect(() => parseWorkDate('2026-02-30')).toThrow(ValidationError);
      expect(() => parseWorkDate('12-09-2026')).toThrow(ValidationError);
    });
  });

  describe('validateChronologicalEvents', () => {
    it('should enforce Start < Lunch < Return < End and minimum lunch duration', () => {
      expect(() =>
        validateChronologicalEvents(
          {
            startTime: new Date('2026-12-09T11:30:00.000Z'),
            lunchTime: new Date('2026-12-09T15:00:00.000Z'),
            returnTime: new Date('2026-12-09T15:45:00.000Z'),
            endTime: new Date('2026-12-09T20:30:00.000Z'),
          },
          60,
        ),
      ).toThrow('Lunch duration must be at least 1 hour.');

      expect(() =>
        validateChronologicalEvents(
          {
            startTime: new Date('2026-12-09T15:30:00.000Z'),
            lunchTime: new Date('2026-12-09T15:00:00.000Z'),
            returnTime: null,
            endTime: null,
          },
          60,
        ),
      ).toThrow('Start time must be earlier than lunch time.');
    });
  });

  describe('validateTimeOffBounds', () => {
    const sessionEvents = {
      startTime: new Date('2026-12-09T11:30:00.000Z'),
      lunchTime: new Date('2026-12-09T15:00:00.000Z'),
      returnTime: new Date('2026-12-09T16:00:00.000Z'),
      endTime: new Date('2026-12-09T20:30:00.000Z'),
    };

    it('should reject time off overlapping lunch break', () => {
      expect(() =>
        validateTimeOffBounds(
          {
            startTime: new Date('2026-12-09T14:45:00.000Z'),
            endTime: new Date('2026-12-09T15:15:00.000Z'),
          },
          sessionEvents,
          [],
        ),
      ).toThrow('Time off cannot overlap with lunch break.');
    });

    it('should reject overlapping time off intervals', () => {
      expect(() =>
        validateTimeOffBounds(
          {
            startTime: new Date('2026-12-09T17:15:00.000Z'),
            endTime: new Date('2026-12-09T18:00:00.000Z'),
          },
          sessionEvents,
          [
            {
              id: 'existing-1',
              startTime: new Date('2026-12-09T17:00:00.000Z'),
              endTime: new Date('2026-12-09T17:30:00.000Z'),
            },
          ],
        ),
      ).toThrow('Time off overlaps with an existing time off entry.');
    });
  });

  describe('calculateDayAdjustedBalanceMinutes', () => {
    it('should count 0 when overtime or deficit is within tolerance and full diff when exceeded', () => {
      expect(calculateDayAdjustedBalanceMinutes(492, 480, 12, 12)).toBe(0);
      expect(calculateDayAdjustedBalanceMinutes(495, 480, 12, 12)).toBe(15);
      expect(calculateDayAdjustedBalanceMinutes(468, 480, 12, 12)).toBe(0);
      expect(calculateDayAdjustedBalanceMinutes(465, 480, 12, 12)).toBe(-15);
      expect(calculateDayAdjustedBalanceMinutes(480, 480, 12, 12)).toBe(0);
    });
  });

  describe('parseMonthRange', () => {
    it('should return UTC month start and end dates', () => {
      const range = parseMonthRange('2026-02');
      expect(range.startDate.toISOString()).toBe('2026-02-01T00:00:00.000Z');
      expect(range.endDate.toISOString()).toBe('2026-02-28T00:00:00.000Z');
    });
  });

  describe('parseOptionalTimestamp / parseRequiredTimestamp', () => {
    const workDate = parseWorkDate('2026-12-09');

    it('should accept ISO-8601 timestamps within 2 days of workDate', () => {
      const parsed = parseRequiredTimestamp('2026-12-09T12:00:00.000Z', 'Start time', workDate);
      expect(parsed.toISOString()).toBe('2026-12-09T12:00:00.000Z');
      expect(parseOptionalTimestamp(null, 'End time', workDate)).toBeNull();
    });

    it('should reject non-ISO timestamps, rollover calendar dates, and distant dates', () => {
      expect(() =>
        parseRequiredTimestamp('December 9, 2026 12:00:00', 'Start time', workDate),
      ).toThrow(ValidationError);
      expect(() =>
        parseRequiredTimestamp('2026-02-30T12:00:00Z', 'Start time', workDate),
      ).toThrow(ValidationError);
      expect(() =>
        parseOptionalTimestamp('1970-01-01T12:00:00.000Z', 'Start time', workDate),
      ).toThrow(ValidationError);
      expect(() =>
        parseOptionalTimestamp('2099-01-01T12:00:00.000Z', 'End time', workDate),
      ).toThrow(ValidationError);
    });
  });

  describe('minute-truncated time arithmetic', () => {
    it('should truncate sub-minute seconds before computing spans and worked minutes', () => {
      const startTime = new Date('2026-12-14T10:30:10.000Z');
      const lunchTime = new Date('2026-12-14T15:25:05.000Z');
      const returnTime = new Date('2026-12-14T16:25:02.000Z');
      const endTime = new Date('2026-12-14T22:08:50.000Z');

      expect(toEpochMinutes(endTime) - toEpochMinutes(returnTime)).toBe(343);
      expect(diffEpochMinutes(returnTime, endTime)).toBe(343);
      expect(
        calculateWorkedMinutes(
          { startTime, lunchTime, returnTime, endTime },
          [
            {
              startTime: new Date('2026-12-14T11:00:00.000Z'),
              endTime: new Date('2026-12-14T11:38:45.000Z'),
            },
          ],
        ),
      ).toBe(600);
    });
  });
});
