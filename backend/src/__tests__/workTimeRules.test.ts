import { ValidationError } from '../shared/errors/AppError';
import {
  parseWorkDate,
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
});
