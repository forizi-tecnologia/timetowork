import { ScheduleType, SnackBreakMode } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../app';
import type { IWorkScheduleRepository } from '../modules/schedules/schedules.repository';
import type { IWorkSessionRepository } from '../modules/sessions/sessions.repository';
import type { WorkSessionWithTimeOffs } from '../modules/sessions/sessions.types';
import type { ITimeOffRepository } from '../modules/time-off/time-off.repository';

const USER_ID = '11111111-1111-1111-1111-111111111111';
const SESSION_ID = '22222222-2222-2222-2222-222222222222';
const ENTRY_ID = '33333333-3333-3333-3333-333333333333';

function buildScheduleRepo(): jest.Mocked<IWorkScheduleRepository> {
  const defaultSchedule = {
    id: '44444444-4444-4444-4444-444444444444',
    userId: USER_ID,
    timezone: 'America/Sao_Paulo',
    scheduleType: ScheduleType.SPLIT,
    workingDays: [1, 2, 3, 4, 5],
    expectedStartTime: '08:30',
    expectedLunchStart: '13:00',
    expectedLunchEnd: '14:00',
    expectedEndTime: '17:30',
    expectedDailyMinutes: 480,
    minLunchMinutes: 60,
    snackBreakMode: SnackBreakMode.TWO_PERIODS,
    snackBreakMinutes: 15,
    minOvertimeMinutes: 0,
    minOwedMinutes: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  return {
    findByUserId: jest.fn().mockResolvedValue(defaultSchedule),
    createDefault: jest.fn().mockResolvedValue(defaultSchedule),
    upsert: jest.fn().mockImplementation(async (_uid, data) => ({
      ...defaultSchedule,
      ...data,
    })),
  };
}

function buildEmptySessionRepo(): jest.Mocked<IWorkSessionRepository> {
  return {
    findByUserAndDate: jest.fn().mockResolvedValue(null),
    findCompletedInRange: jest.fn().mockResolvedValue([]),
    findAllInRange: jest.fn().mockResolvedValue([]),
    upsertSession: jest.fn(),
    clearEvents: jest.fn(),
  };
}

describe('Sessions, Time Off, and Schedule routes', () => {
  it('should return an empty virtual session when no session exists for workDate', async () => {
    const sessionRepo = buildEmptySessionRepo();

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: buildScheduleRepo(),
      sessionRepository: sessionRepo,
    });

    const res = await request(app).get('/api/sessions/2026-12-09');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: null,
      workDate: '2026-12-09',
      startTime: null,
      lunchTime: null,
      returnTime: null,
      endTime: null,
      notes: null,
      timeOffs: [],
      snackBreaks: [],
    });
  });

  it('should reject invalid chronological timestamps with 400 and save valid ones', async () => {
    const existing: WorkSessionWithTimeOffs = {
      id: SESSION_ID,
      userId: USER_ID,
      workDate: new Date('2026-12-09T00:00:00.000Z'),
      startTime: new Date('2026-12-09T12:00:00.000Z'),
      lunchTime: null,
      returnTime: null,
      endTime: null,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      timeOffs: [],
    };

    const sessionRepo: jest.Mocked<IWorkSessionRepository> = {
      ...buildEmptySessionRepo(),
      findByUserAndDate: jest.fn().mockResolvedValue(existing),
      upsertSession: jest.fn().mockImplementation(async (_uid, workDate, data) => ({
        ...existing,
        workDate,
        ...data,
      })),
    };

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: buildScheduleRepo(),
      sessionRepository: sessionRepo,
    });

    const invalidRes = await request(app)
      .put('/api/sessions/2026-12-09')
      .send({ lunchTime: '2026-12-09T11:30:00.000Z' });

    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.message).toBe('Start time must be earlier than lunch time.');
    expect(invalidRes.body.code).toBe('SESSION_START_BEFORE_LUNCH');

    const validRes = await request(app)
      .put('/api/sessions/2026-12-09')
      .send({ lunchTime: '2026-12-09T15:00:00.000Z' });

    expect(validRes.status).toBe(200);
    expect(validRes.body.lunchTime).toBe('2026-12-09T15:00:00.000Z');
  });

  it('should return machine-readable error code and params for minimum lunch duration violations', async () => {
    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: buildScheduleRepo(),
      sessionRepository: buildEmptySessionRepo(),
    });

    const sessionRes = await request(app)
      .put('/api/sessions/2026-12-09')
      .send({
        startTime: '2026-12-09T11:30:00.000Z',
        lunchTime: '2026-12-09T15:00:00.000Z',
        returnTime: '2026-12-09T15:30:00.000Z',
      });

    expect(sessionRes.status).toBe(400);
    expect(sessionRes.body).toEqual({
      message: 'Lunch duration must be at least 1 hour.',
      code: 'SESSION_LUNCH_MIN_DURATION',
      params: { minLunchMinutes: 60 },
    });

    const scheduleRes = await request(app).put('/api/schedule').send({
      timezone: 'America/Sao_Paulo',
      scheduleType: 'SPLIT',
      workingDays: [1, 2, 3, 4, 5],
      expectedStartTime: '08:30',
      expectedLunchStart: '13:00',
      expectedLunchEnd: '13:30',
      expectedEndTime: '17:30',
      expectedDailyMinutes: 480,
      minLunchMinutes: 60,
      snackBreakMode: SnackBreakMode.TWO_PERIODS,
      snackBreakMinutes: 15,
      minOvertimeMinutes: 12,
      minOwedMinutes: 12,
    });

    expect(scheduleRes.status).toBe(400);
    expect(scheduleRes.body).toEqual({
      message: 'Expected lunch break cannot be shorter than the minimum 60 minutes.',
      code: 'SCHEDULE_LUNCH_MIN_DURATION',
      params: { minLunchMinutes: 60 },
    });
  });

  it('should reject non-string timestamps and invalid or oversized session notes', async () => {
    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: buildScheduleRepo(),
      sessionRepository: buildEmptySessionRepo(),
    });

    const badTimestampRes = await request(app)
      .put('/api/sessions/2026-12-09')
      .send({ startTime: 12345 });

    expect(badTimestampRes.status).toBe(400);
    expect(badTimestampRes.body.code).toBe('SESSION_INVALID_TIMESTAMP');

    const badNotesTypeRes = await request(app)
      .put('/api/sessions/2026-12-09')
      .send({ notes: { text: 'invalid' } });

    expect(badNotesTypeRes.status).toBe(400);
    expect(badNotesTypeRes.body.code).toBe('VALIDATION_ERROR');

    const longNotesRes = await request(app)
      .put('/api/sessions/2026-12-09')
      .send({ notes: 'x'.repeat(1001) });

    expect(longNotesRes.status).toBe(400);
    expect(longNotesRes.body.code).toBe('VALIDATION_ERROR');
  });

  it('should cascade-clear subsequent events when clearing return time', async () => {
    const existing: WorkSessionWithTimeOffs = {
      id: SESSION_ID,
      userId: USER_ID,
      workDate: new Date('2026-12-09T00:00:00.000Z'),
      startTime: new Date('2026-12-09T11:30:00.000Z'),
      lunchTime: new Date('2026-12-09T15:00:00.000Z'),
      returnTime: new Date('2026-12-09T16:00:00.000Z'),
      endTime: new Date('2026-12-09T20:30:00.000Z'),
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      timeOffs: [],
    };

    const sessionRepo: jest.Mocked<IWorkSessionRepository> = {
      ...buildEmptySessionRepo(),
      findByUserAndDate: jest.fn().mockResolvedValue(existing),
      clearEvents: jest.fn().mockImplementation(async (_sid, _uid, cleared) => ({
        ...existing,
        ...cleared,
      })),
    };

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: buildScheduleRepo(),
      sessionRepository: sessionRepo,
    });

    const res = await request(app).delete('/api/sessions/2026-12-09/events/return');

    expect(res.status).toBe(200);
    expect(sessionRepo.clearEvents).toHaveBeenCalledWith(
      SESSION_ID,
      USER_ID,
      {
        startTime: existing.startTime,
        lunchTime: existing.lunchTime,
        returnTime: null,
        endTime: null,
      },
      false,
      true,
    );
    expect(res.body.returnTime).toBeNull();
    expect(res.body.endTime).toBeNull();
  });

  it('should return 404 when deleting a time off entry owned by another user or missing', async () => {
    const timeOffRepo: jest.Mocked<ITimeOffRepository> = {
      create: jest.fn(),
      findByIdForUser: jest.fn().mockResolvedValue(null),
      update: jest.fn(),
      deleteById: jest.fn(),
    };

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      timeOffRepository: timeOffRepo,
    });

    const res = await request(app).delete(`/api/time-off/${ENTRY_ID}`);
    expect(res.status).toBe(404);
    expect(timeOffRepo.deleteById).not.toHaveBeenCalled();
  });

  it('should update a time off entry when valid and non-overlapping', async () => {
    const existingSession = {
      id: SESSION_ID,
      userId: USER_ID,
      workDate: new Date('2026-12-09T00:00:00.000Z'),
      startTime: new Date('2026-12-09T11:30:00.000Z'),
      lunchTime: new Date('2026-12-09T15:00:00.000Z'),
      returnTime: new Date('2026-12-09T16:00:00.000Z'),
      endTime: new Date('2026-12-09T20:30:00.000Z'),
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      timeOffs: [
        {
          id: ENTRY_ID,
          workSessionId: SESSION_ID,
          userId: USER_ID,
          snackBreakEntryId: null,
          startTime: new Date('2026-12-09T17:00:00.000Z'),
          endTime: new Date('2026-12-09T17:30:00.000Z'),
          reason: 'Old',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    };

    const timeOffRepo: jest.Mocked<ITimeOffRepository> = {
      create: jest.fn(),
      findByIdForUser: jest.fn().mockResolvedValue({
        ...existingSession.timeOffs[0],
        workSession: existingSession,
      }),
      update: jest.fn().mockResolvedValue({
        ...existingSession.timeOffs[0],
        startTime: new Date('2026-12-09T17:15:00.000Z'),
        endTime: new Date('2026-12-09T17:45:00.000Z'),
        reason: 'Updated reason',
      }),
      deleteById: jest.fn(),
    };

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      timeOffRepository: timeOffRepo,
    });

    const res = await request(app).put(`/api/time-off/${ENTRY_ID}`).send({
      startTime: '2026-12-09T17:15:00.000Z',
      endTime: '2026-12-09T17:45:00.000Z',
      reason: 'Updated reason',
    });

    expect(res.status).toBe(200);
    expect(res.body.reason).toBe('Updated reason');
    expect(res.body.endTime).toBe('2026-12-09T17:45:00.000Z');
  });

  it('should reject time off reason longer than 100 characters', async () => {
    const existingSession = {
      id: SESSION_ID,
      userId: USER_ID,
      workDate: new Date('2026-12-09T00:00:00.000Z'),
      startTime: new Date('2026-12-09T11:30:00.000Z'),
      lunchTime: null,
      returnTime: null,
      endTime: null,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      timeOffs: [],
    };

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      sessionRepository: {
        ...buildEmptySessionRepo(),
        findByUserAndDate: jest.fn().mockResolvedValue(existingSession),
      },
      timeOffRepository: {
        create: jest.fn(),
        findByIdForUser: jest.fn(),
        update: jest.fn(),
        deleteById: jest.fn(),
      },
    });

    const res = await request(app)
      .post('/api/sessions/2026-12-09/time-off')
      .send({
        startTime: '2026-12-09T12:00:00.000Z',
        endTime: '2026-12-09T12:30:00.000Z',
        reason: 'a'.repeat(101),
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Time off reason must be at most 100 characters.');
    expect(res.body.code).toBe('TIME_OFF_REASON_TOO_LONG');
  });

  it('should reject schedule limits above 999 or 100 minutes', async () => {
    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: buildScheduleRepo(),
    });

    const dailyRes = await request(app).put('/api/schedule').send({
      timezone: 'America/Sao_Paulo',
      scheduleType: 'SPLIT',
      workingDays: [1, 2, 3, 4, 5],
      expectedStartTime: '08:30',
      expectedLunchStart: '13:00',
      expectedLunchEnd: '14:00',
      expectedEndTime: '17:30',
      expectedDailyMinutes: 1000,
      minLunchMinutes: 60,
      snackBreakMode: SnackBreakMode.TWO_PERIODS,
      snackBreakMinutes: 15,
      minOvertimeMinutes: 12,
      minOwedMinutes: 12,
    });

    expect(dailyRes.status).toBe(400);
    expect(dailyRes.body.code).toBe('SCHEDULE_INVALID_DAILY_MINUTES');

    const toleranceRes = await request(app).put('/api/schedule').send({
      timezone: 'America/Sao_Paulo',
      scheduleType: 'SPLIT',
      workingDays: [1, 2, 3, 4, 5],
      expectedStartTime: '08:30',
      expectedLunchStart: '13:00',
      expectedLunchEnd: '14:00',
      expectedEndTime: '17:30',
      expectedDailyMinutes: 480,
      minLunchMinutes: 60,
      minOvertimeMinutes: 101,
      minOwedMinutes: 12,
    });

    expect(toleranceRes.status).toBe(400);
    expect(toleranceRes.body.code).toBe('SCHEDULE_INVALID_MIN_OVERTIME');
  });

  it('should save and return updated work schedule', async () => {
    const scheduleRepo = buildScheduleRepo();

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: scheduleRepo,
    });

    const res = await request(app)
      .put('/api/schedule')
      .send({
        timezone: 'America/Sao_Paulo',
        scheduleType: 'CONTINUOUS',
        workingDays: [1, 2, 3, 4, 5],
        expectedStartTime: '08:30',
        expectedLunchStart: null,
        expectedLunchEnd: null,
        expectedEndTime: '17:30',
        expectedDailyMinutes: 540,
        minLunchMinutes: 0,
        minOvertimeMinutes: 12,
        minOwedMinutes: 12,
      });

    expect(res.status).toBe(200);
    expect(res.body.scheduleType).toBe('CONTINUOUS');
    expect(res.body.minLunchMinutes).toBe(0);
    expect(res.body.minOvertimeMinutes).toBe(12);
    expect(res.body.minOwedMinutes).toBe(12);
  });

  it('should apply overtime and owed tolerance thresholds per completed day', async () => {
    const scheduleRepo = buildScheduleRepo();
    scheduleRepo.findByUserId.mockResolvedValue({
      id: '44444444-4444-4444-4444-444444444444',
      userId: USER_ID,
      timezone: 'America/Sao_Paulo',
      scheduleType: ScheduleType.SPLIT,
      workingDays: [1, 2, 3, 4, 5],
      expectedStartTime: '08:30',
      expectedLunchStart: '13:00',
      expectedLunchEnd: '14:00',
      expectedEndTime: '17:30',
      expectedDailyMinutes: 480,
      minLunchMinutes: 60,
      snackBreakMode: SnackBreakMode.TWO_PERIODS,
      snackBreakMinutes: 15,
      minOvertimeMinutes: 12,
      minOwedMinutes: 12,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const dayWithinTolerance: WorkSessionWithTimeOffs = {
      id: SESSION_ID,
      userId: USER_ID,
      workDate: new Date('2026-12-07T00:00:00.000Z'),
      startTime: new Date('2026-12-07T11:30:00.000Z'),
      lunchTime: new Date('2026-12-07T15:00:00.000Z'),
      returnTime: new Date('2026-12-07T16:00:00.000Z'),
      endTime: new Date('2026-12-07T20:42:00.000Z'),
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      timeOffs: [],
    };

    const dayOverTolerance: WorkSessionWithTimeOffs = {
      id: '55555555-5555-5555-5555-555555555555',
      userId: USER_ID,
      workDate: new Date('2026-12-08T00:00:00.000Z'),
      startTime: new Date('2026-12-08T11:30:00.000Z'),
      lunchTime: new Date('2026-12-08T15:00:00.000Z'),
      returnTime: new Date('2026-12-08T16:00:00.000Z'),
      endTime: new Date('2026-12-08T20:45:00.000Z'),
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      timeOffs: [],
    };

    const sessionRepo: jest.Mocked<IWorkSessionRepository> = {
      ...buildEmptySessionRepo(),
      findCompletedInRange: jest
        .fn()
        .mockResolvedValue([dayWithinTolerance, dayOverTolerance]),
    };

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: scheduleRepo,
      sessionRepository: sessionRepo,
    });

    const res = await request(app).get('/api/sessions/balance?month=2026-12');
    expect(res.status).toBe(200);
    expect(res.body.extraMinutes).toBe(15);
    expect(res.body.owedMinutes).toBe(0);
  });

  it('should calculate cumulative extra and owed minutes until date', async () => {
    const completedDay1: WorkSessionWithTimeOffs = {
      id: SESSION_ID,
      userId: USER_ID,
      workDate: new Date('2026-12-08T00:00:00.000Z'),
      startTime: new Date('2026-12-08T11:30:00.000Z'),
      lunchTime: new Date('2026-12-08T15:00:00.000Z'),
      returnTime: new Date('2026-12-08T16:00:00.000Z'),
      endTime: new Date('2026-12-08T21:00:00.000Z'),
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      timeOffs: [
        {
          id: ENTRY_ID,
          workSessionId: SESSION_ID,
          userId: USER_ID,
          snackBreakEntryId: null,
          startTime: new Date('2026-12-08T17:00:00.000Z'),
          endTime: new Date('2026-12-08T17:15:00.000Z'),
          reason: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    };

    const sessionRepo: jest.Mocked<IWorkSessionRepository> = {
      ...buildEmptySessionRepo(),
      findCompletedInRange: jest.fn().mockResolvedValue([completedDay1]),
    };

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: buildScheduleRepo(),
      sessionRepository: sessionRepo,
    });

    const res = await request(app).get('/api/sessions/balance?month=2026-12');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      month: '2026-12',
      completedDays: 1,
      totalWorkedMinutes: 495,
      totalExpectedMinutes: 480,
      netMinutes: 15,
      extraMinutes: 15,
      owedMinutes: 0,
    });
  });
});
