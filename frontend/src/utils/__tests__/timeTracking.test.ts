import { describe, expect, it } from 'vitest';
import {
  getPreviousWorkEvent,
  getScheduledLunchDurationMinutes,
  resolveScheduledStepTime,
  type ScheduledTimeConfig,
  type WorkDayEvents,
} from '../timeTracking';

const BASE_SCHEDULE: ScheduledTimeConfig = {
  expectedStartTime: '08:00',
  expectedLunchStart: '12:00',
  expectedLunchEnd: '14:00',
  expectedEndTime: '18:00',
  minLunchMinutes: 60,
};

const EMPTY_EVENTS: WorkDayEvents = {
  start: null,
  lunch: null,
  return: null,
  end: null,
};

describe('timeTracking scheduled time helpers', () => {
  it('returns previous step in chronological order', () => {
    expect(getPreviousWorkEvent('start')).toBeNull();
    expect(getPreviousWorkEvent('lunch')).toBe('start');
    expect(getPreviousWorkEvent('return')).toBe('lunch');
    expect(getPreviousWorkEvent('end')).toBe('return');
  });

  it('computes lunch duration from configured lunch window and falls back to minLunchMinutes', () => {
    expect(getScheduledLunchDurationMinutes(BASE_SCHEDULE)).toBe(120);
    expect(
      getScheduledLunchDurationMinutes({
        expectedLunchStart: '13:00',
        expectedLunchEnd: '14:00',
        minLunchMinutes: 60,
      }),
    ).toBe(60);
    expect(
      getScheduledLunchDurationMinutes({
        expectedLunchStart: null,
        expectedLunchEnd: null,
        minLunchMinutes: 45,
      }),
    ).toBe(45);
    expect(
      getScheduledLunchDurationMinutes({
        expectedLunchStart: '13:00',
        expectedLunchEnd: '13:30',
        minLunchMinutes: 60,
      }),
    ).toBe(60);
    expect(getScheduledLunchDurationMinutes(null)).toBe(60);
  });

  it('resolves scheduled times for start, lunch, return, and end', () => {
    expect(resolveScheduledStepTime('start', EMPTY_EVENTS, BASE_SCHEDULE)).toBe('08:00');
    expect(resolveScheduledStepTime('lunch', EMPTY_EVENTS, BASE_SCHEDULE)).toBe('12:00');
    expect(resolveScheduledStepTime('return', EMPTY_EVENTS, BASE_SCHEDULE)).toBeNull();
    expect(resolveScheduledStepTime('end', EMPTY_EVENTS, BASE_SCHEDULE)).toBe('18:00');

    const withLunch: WorkDayEvents = { ...EMPTY_EVENTS, start: '08:00', lunch: '12:31' };
    expect(resolveScheduledStepTime('return', withLunch, BASE_SCHEDULE)).toBe('14:31');

    const oneHourSchedule: ScheduledTimeConfig = {
      ...BASE_SCHEDULE,
      expectedLunchStart: '12:00',
      expectedLunchEnd: '13:00',
    };
    expect(resolveScheduledStepTime('return', withLunch, oneHourSchedule)).toBe('13:31');
  });

  it('returns null when schedule is missing, lunch window overflows midnight, or start/lunch are invalid', () => {
    expect(resolveScheduledStepTime('start', EMPTY_EVENTS, null)).toBeNull();
    expect(
      resolveScheduledStepTime(
        'lunch',
        EMPTY_EVENTS,
        { ...BASE_SCHEDULE, expectedLunchStart: null },
      ),
    ).toBeNull();
    expect(
      resolveScheduledStepTime(
        'return',
        { ...EMPTY_EVENTS, start: '20:00', lunch: '23:30' },
        BASE_SCHEDULE,
      ),
    ).toBeNull();
    expect(
      resolveScheduledStepTime(
        'start',
        EMPTY_EVENTS,
        { ...BASE_SCHEDULE, expectedStartTime: 'invalid' },
      ),
    ).toBeNull();
  });
});
