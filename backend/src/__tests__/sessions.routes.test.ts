import { ScheduleType, SnackBreakMode, SnackPeriod } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../app';
import type { CreateAuditLogData, IAuditLogRepository } from '../modules/audit/audit.repository';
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
    recordLastActivity: jest.fn().mockResolvedValue(undefined),
    findIncompleteBeforeDate: jest.fn().mockResolvedValue([]),
    findPendingAutoEndConfirmations: jest.fn().mockResolvedValue([]),
    markAutoEnded: jest.fn().mockResolvedValue(false),
    confirmAutoEnd: jest.fn().mockResolvedValue(null),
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
      autoEnded: false,
      autoEndConfirmedAt: null,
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
      lastActivityAt: null,
      autoEnded: false,
      autoEndConfirmedAt: null,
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
      lastActivityAt: null,
      autoEnded: false,
      autoEndConfirmedAt: null,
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
      lastActivityAt: null,
      autoEnded: false,
      autoEndConfirmedAt: null,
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
      lastActivityAt: null,
      autoEnded: false,
      autoEndConfirmedAt: null,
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
      lastActivityAt: null,
      autoEnded: false,
      autoEndConfirmedAt: null,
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
      lastActivityAt: null,
      autoEnded: false,
      autoEndConfirmedAt: null,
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
      lastActivityAt: null,
      autoEnded: false,
      autoEndConfirmedAt: null,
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

  it('should truncate sub-minute seconds when computing monthly balance', async () => {
    const mondayWithSeconds: WorkSessionWithTimeOffs = {
      id: SESSION_ID,
      userId: USER_ID,
      workDate: new Date('2026-12-14T00:00:00.000Z'),
      startTime: new Date('2026-12-14T10:30:10.000Z'),
      lunchTime: new Date('2026-12-14T15:25:05.000Z'),
      returnTime: new Date('2026-12-14T16:25:02.000Z'),
      endTime: new Date('2026-12-14T22:08:50.000Z'),
      lastActivityAt: null,
      autoEnded: false,
      autoEndConfirmedAt: null,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      timeOffs: [
        {
          id: ENTRY_ID,
          workSessionId: SESSION_ID,
          userId: USER_ID,
          snackBreakEntryId: null,
          startTime: new Date('2026-12-14T12:00:00.000Z'),
          endTime: new Date('2026-12-14T12:38:00.000Z'),
          reason: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    };

    const sessionRepo: jest.Mocked<IWorkSessionRepository> = {
      ...buildEmptySessionRepo(),
      findCompletedInRange: jest.fn().mockResolvedValue([mondayWithSeconds]),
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
      totalWorkedMinutes: 600,
      totalExpectedMinutes: 480,
      netMinutes: 120,
      extraMinutes: 120,
      owedMinutes: 0,
    });
  });
});

function buildStatefulSessionRepo(
  initialSessions: WorkSessionWithTimeOffs[],
): jest.Mocked<IWorkSessionRepository> {
  const store: WorkSessionWithTimeOffs[] = initialSessions.map(session => ({
    ...session,
    timeOffs: [...session.timeOffs],
    snackBreaks: [...(session.snackBreaks ?? [])],
  }));

  const cloneSession = (session: WorkSessionWithTimeOffs): WorkSessionWithTimeOffs => ({
    ...session,
    timeOffs: [...session.timeOffs],
    snackBreaks: [...(session.snackBreaks ?? [])],
  });

  return {
    findByUserAndDate: jest.fn().mockImplementation(async (userId, workDate) => {
      const targetTime = workDate.getTime();
      const found = store.find(
        session => session.userId === userId && session.workDate.getTime() === targetTime,
      );

      return found ? cloneSession(found) : null;
    }),
    findCompletedInRange: jest.fn().mockResolvedValue([]),
    findAllInRange: jest.fn().mockResolvedValue([]),
    upsertSession: jest.fn().mockImplementation(async (userId, workDate, data) => {
      const targetTime = workDate.getTime();
      const existingIdx = store.findIndex(
        session => session.userId === userId && session.workDate.getTime() === targetTime,
      );

      if (existingIdx >= 0) {
        const current = store[existingIdx];
        const updated: WorkSessionWithTimeOffs = {
          ...current,
          startTime: data.startTime,
          lunchTime: data.lunchTime,
          returnTime: data.returnTime,
          endTime: data.endTime,
          notes: data.notes,
          autoEnded: data.autoEnded !== undefined ? data.autoEnded : current.autoEnded,
          autoEndConfirmedAt:
            data.autoEndConfirmedAt !== undefined
              ? data.autoEndConfirmedAt
              : current.autoEndConfirmedAt,
          lastActivityAt:
            data.lastActivityAt !== undefined ? data.lastActivityAt : current.lastActivityAt,
          updatedAt: new Date(),
        };
        store[existingIdx] = updated;

        return cloneSession(updated);
      }

      const created: WorkSessionWithTimeOffs = {
        id: SESSION_ID,
        userId,
        workDate,
        startTime: data.startTime,
        lunchTime: data.lunchTime,
        returnTime: data.returnTime,
        endTime: data.endTime,
        notes: data.notes,
        autoEnded: data.autoEnded ?? false,
        autoEndConfirmedAt: data.autoEndConfirmedAt ?? null,
        lastActivityAt: data.lastActivityAt ?? null,
        createdAt: new Date(),
        updatedAt: new Date(),
        timeOffs: [],
        snackBreaks: [],
      };
      store.push(created);

      return cloneSession(created);
    }),
    clearEvents: jest.fn().mockImplementation(
      async (sessionId, userId, clearedEvents, clearTimeOffs, clearAfternoonSnack) => {
        const found = store.find(s => s.id === sessionId && s.userId === userId);
        if (!found) throw new Error('Session not found');

        found.startTime = clearedEvents.startTime;
        found.lunchTime = clearedEvents.lunchTime;
        found.returnTime = clearedEvents.returnTime;
        found.endTime = clearedEvents.endTime;

        if (clearTimeOffs) {
          found.timeOffs = [];
          found.snackBreaks = [];
        } else if (clearAfternoonSnack) {
          const afternoonIds = new Set(
            (found.snackBreaks ?? [])
              .filter(s => s.period === SnackPeriod.AFTERNOON)
              .map(s => s.id),
          );
          found.timeOffs = found.timeOffs.filter(
            t => !t.snackBreakEntryId || !afternoonIds.has(t.snackBreakEntryId),
          );
          found.snackBreaks = (found.snackBreaks ?? []).filter(
            s => s.period !== SnackPeriod.AFTERNOON,
          );
        }

        return cloneSession(found);
      },
    ),
    recordLastActivity: jest.fn().mockImplementation(async (userId, workDate, lastActivityAt) => {
      const targetTime = workDate.getTime();
      const found = store.find(
        session =>
          session.userId === userId &&
          session.workDate.getTime() === targetTime &&
          session.startTime !== null &&
          session.lunchTime !== null &&
          session.returnTime !== null &&
          session.returnTime.getTime() < lastActivityAt.getTime() &&
          session.endTime === null,
      );

      if (found) found.lastActivityAt = lastActivityAt;
    }),
    findIncompleteBeforeDate: jest.fn().mockImplementation(async (userId, beforeWorkDate) => {
      const cutoff = beforeWorkDate.getTime();

      return store
        .filter(
          session =>
            session.userId === userId &&
            session.workDate.getTime() < cutoff &&
            session.startTime !== null &&
            session.lunchTime !== null &&
            session.returnTime !== null &&
            session.endTime === null,
        )
        .sort((a, b) => a.workDate.getTime() - b.workDate.getTime())
        .map(cloneSession);
    }),
    findPendingAutoEndConfirmations: jest.fn().mockImplementation(async userId =>
      store
        .filter(
          session =>
            session.userId === userId &&
            session.autoEnded &&
            session.autoEndConfirmedAt === null &&
            session.endTime !== null,
        )
        .sort((a, b) => b.workDate.getTime() - a.workDate.getTime())
        .map(cloneSession),
    ),
    markAutoEnded: jest.fn().mockImplementation(async (sessionId, userId, endTime) => {
      const found = store.find(
        session => session.id === sessionId && session.userId === userId && session.endTime === null,
      );

      if (!found) return false;

      found.endTime = endTime;
      found.autoEnded = true;
      found.autoEndConfirmedAt = null;

      return true;
    }),
    confirmAutoEnd: jest.fn().mockImplementation(async (userId, workDate, confirmedAt) => {
      const targetTime = workDate.getTime();
      const found = store.find(
        session => session.userId === userId && session.workDate.getTime() === targetTime,
      );

      if (!found) return null;

      found.autoEndConfirmedAt = confirmedAt;

      return cloneSession(found);
    }),
  };
}

describe('Smart Auto-End routes', () => {
  const OTHER_USER_ID = '99999999-9999-9999-9999-999999999999';

  afterEach(() => {
    jest.useRealTimers();
  });

  it('POST /api/sessions/:workDate/activity stamps lastActivityAt when 3 events exist and no-ops otherwise', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-14T21:15:00.000Z'));

    const threeEventsSession: WorkSessionWithTimeOffs = {
      id: SESSION_ID,
      userId: USER_ID,
      workDate: new Date('2026-12-14T00:00:00.000Z'),
      startTime: new Date('2026-12-14T11:30:00.000Z'),
      lunchTime: new Date('2026-12-14T15:00:00.000Z'),
      returnTime: new Date('2026-12-14T16:00:00.000Z'),
      endTime: null,
      lastActivityAt: null,
      autoEnded: false,
      autoEndConfirmedAt: null,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      timeOffs: [],
      snackBreaks: [],
    };

    const twoEventsSession: WorkSessionWithTimeOffs = {
      ...threeEventsSession,
      id: '55555555-5555-5555-5555-555555555555',
      workDate: new Date('2026-12-13T00:00:00.000Z'),
      returnTime: null,
    };

    const completedSession: WorkSessionWithTimeOffs = {
      ...threeEventsSession,
      id: '66666666-6666-6666-6666-666666666666',
      workDate: new Date('2026-12-12T00:00:00.000Z'),
      endTime: new Date('2026-12-12T20:30:00.000Z'),
    };

    const sessionRepo = buildStatefulSessionRepo([
      threeEventsSession,
      twoEventsSession,
      completedSession,
    ]);

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: buildScheduleRepo(),
      sessionRepository: sessionRepo,
    });

    const activeRes = await request(app).post('/api/sessions/2026-12-14/activity');
    expect(activeRes.status).toBe(204);
    expect(sessionRepo.recordLastActivity).toHaveBeenCalledTimes(1);
    expect(sessionRepo.recordLastActivity).toHaveBeenCalledWith(
      USER_ID,
      new Date('2026-12-14T00:00:00.000Z'),
      new Date('2026-12-14T21:15:00.000Z'),
    );

    const twoEventsRes = await request(app).post('/api/sessions/2026-12-13/activity');
    expect(twoEventsRes.status).toBe(204);

    const completedRes = await request(app).post('/api/sessions/2026-12-12/activity');
    expect(completedRes.status).toBe(204);

    const missingRes = await request(app).post('/api/sessions/2026-12-11/activity');
    expect(missingRes.status).toBe(204);

    expect(sessionRepo.findByUserAndDate).not.toHaveBeenCalled();

    const storedActive = await sessionRepo.findByUserAndDate(
      USER_ID,
      new Date('2026-12-14T00:00:00.000Z'),
    );
    const storedTwoEvents = await sessionRepo.findByUserAndDate(
      USER_ID,
      new Date('2026-12-13T00:00:00.000Z'),
    );
    const storedCompleted = await sessionRepo.findByUserAndDate(
      USER_ID,
      new Date('2026-12-12T00:00:00.000Z'),
    );

    expect(storedActive?.lastActivityAt?.toISOString()).toBe('2026-12-14T21:15:00.000Z');
    expect(storedTwoEvents?.lastActivityAt).toBeNull();
    expect(storedCompleted?.lastActivityAt).toBeNull();
  });

  it('POST /api/sessions/auto-end/reconcile leaves today and manual sessions untouched and auto-ends prior incomplete days', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-14T15:00:00.000Z'));

    const withActivityId = '22222222-2222-2222-2222-222222222201';
    const fallbackExpectedId = '22222222-2222-2222-2222-222222222202';
    const clampedByTimeOffId = '22222222-2222-2222-2222-222222222203';
    const manualCompletedId = '22222222-2222-2222-2222-222222222204';
    const todayIncompleteId = '22222222-2222-2222-2222-222222222205';

    const sessionWithActivity: WorkSessionWithTimeOffs = {
      id: withActivityId,
      userId: USER_ID,
      workDate: new Date('2026-12-10T00:00:00.000Z'),
      startTime: new Date('2026-12-10T11:30:00.000Z'),
      lunchTime: new Date('2026-12-10T15:00:00.000Z'),
      returnTime: new Date('2026-12-10T16:00:00.000Z'),
      endTime: null,
      lastActivityAt: new Date('2026-12-10T21:12:00.000Z'),
      autoEnded: false,
      autoEndConfirmedAt: null,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      timeOffs: [],
      snackBreaks: [],
    };

    const sessionFallbackExpected: WorkSessionWithTimeOffs = {
      id: fallbackExpectedId,
      userId: USER_ID,
      workDate: new Date('2026-12-11T00:00:00.000Z'),
      startTime: new Date('2026-12-11T11:30:00.000Z'),
      lunchTime: new Date('2026-12-11T15:00:00.000Z'),
      returnTime: new Date('2026-12-11T16:00:00.000Z'),
      endTime: null,
      lastActivityAt: null,
      autoEnded: false,
      autoEndConfirmedAt: null,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      timeOffs: [
        {
          id: '33333333-3333-3333-3333-333333333301',
          workSessionId: fallbackExpectedId,
          userId: USER_ID,
          snackBreakEntryId: null,
          startTime: new Date('2026-12-11T17:00:00.000Z'),
          endTime: new Date('2026-12-11T17:30:00.000Z'),
          reason: 'Appointment',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
      snackBreaks: [],
    };

    const sessionClampedBySafeFloor: WorkSessionWithTimeOffs = {
      id: clampedByTimeOffId,
      userId: USER_ID,
      workDate: new Date('2026-12-12T00:00:00.000Z'),
      startTime: new Date('2026-12-12T11:30:00.000Z'),
      lunchTime: new Date('2026-12-12T15:00:00.000Z'),
      returnTime: new Date('2026-12-12T16:00:00.000Z'),
      endTime: null,
      lastActivityAt: new Date('2026-12-12T16:15:00.000Z'),
      autoEnded: false,
      autoEndConfirmedAt: null,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      timeOffs: [
        {
          id: '33333333-3333-3333-3333-333333333302',
          workSessionId: clampedByTimeOffId,
          userId: USER_ID,
          snackBreakEntryId: null,
          startTime: new Date('2026-12-12T16:30:00.000Z'),
          endTime: new Date('2026-12-12T17:10:00.000Z'),
          reason: 'Errand',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
      snackBreaks: [
        {
          id: '33333333-3333-3333-3333-333333333303',
          workSessionId: clampedByTimeOffId,
          userId: USER_ID,
          period: SnackPeriod.AFTERNOON,
          startTime: new Date('2026-12-12T17:15:00.000Z'),
          endTime: new Date('2026-12-12T17:30:00.000Z'),
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    };

    const manualCompletedSession: WorkSessionWithTimeOffs = {
      id: manualCompletedId,
      userId: USER_ID,
      workDate: new Date('2026-12-09T00:00:00.000Z'),
      startTime: new Date('2026-12-09T11:30:00.000Z'),
      lunchTime: new Date('2026-12-09T15:00:00.000Z'),
      returnTime: new Date('2026-12-09T16:00:00.000Z'),
      endTime: new Date('2026-12-09T20:30:00.000Z'),
      lastActivityAt: null,
      autoEnded: false,
      autoEndConfirmedAt: null,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      timeOffs: [],
      snackBreaks: [],
    };

    const todayIncompleteSession: WorkSessionWithTimeOffs = {
      id: todayIncompleteId,
      userId: USER_ID,
      workDate: new Date('2026-12-14T00:00:00.000Z'),
      startTime: new Date('2026-12-14T11:30:00.000Z'),
      lunchTime: new Date('2026-12-14T15:00:00.000Z'),
      returnTime: new Date('2026-12-14T16:00:00.000Z'),
      endTime: null,
      lastActivityAt: null,
      autoEnded: false,
      autoEndConfirmedAt: null,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      timeOffs: [],
      snackBreaks: [],
    };

    const sessionRepo = buildStatefulSessionRepo([
      manualCompletedSession,
      sessionWithActivity,
      sessionFallbackExpected,
      sessionClampedBySafeFloor,
      todayIncompleteSession,
    ]);

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: buildScheduleRepo(),
      sessionRepository: sessionRepo,
    });

    const reconcileRes = await request(app).post('/api/sessions/auto-end/reconcile');
    expect(reconcileRes.status).toBe(200);
    expect(sessionRepo.findIncompleteBeforeDate).toHaveBeenCalledWith(
      USER_ID,
      new Date('2026-12-14T00:00:00.000Z'),
    );

    expect(reconcileRes.body.pendingConfirmations).toHaveLength(3);
    expect(reconcileRes.body.pendingConfirmations[0]).toMatchObject({
      workDate: '2026-12-12',
      endTime: '2026-12-12T17:30:00.000Z',
      autoEnded: true,
      autoEndConfirmedAt: null,
    });
    expect(reconcileRes.body.pendingConfirmations[1]).toMatchObject({
      workDate: '2026-12-11',
      endTime: '2026-12-11T21:00:00.000Z',
      autoEnded: true,
      autoEndConfirmedAt: null,
    });
    expect(reconcileRes.body.pendingConfirmations[2]).toMatchObject({
      workDate: '2026-12-10',
      endTime: '2026-12-10T21:12:00.000Z',
      autoEnded: true,
      autoEndConfirmedAt: null,
    });

    const todayGetRes = await request(app).get('/api/sessions/2026-12-14');
    expect(todayGetRes.status).toBe(200);
    expect(todayGetRes.body.endTime).toBeNull();
    expect(todayGetRes.body.autoEnded).toBe(false);

    const manualGetRes = await request(app).get('/api/sessions/2026-12-09');
    expect(manualGetRes.status).toBe(200);
    expect(manualGetRes.body.endTime).toBe('2026-12-09T20:30:00.000Z');
    expect(manualGetRes.body.autoEnded).toBe(false);
  });

  it('POST /api/sessions/:workDate/auto-end/confirm confirms auto-end, clears it from pending confirmations, and enforces 404 isolation', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-14T15:00:00.000Z'));

    const autoEndedSession: WorkSessionWithTimeOffs = {
      id: SESSION_ID,
      userId: USER_ID,
      workDate: new Date('2026-12-11T00:00:00.000Z'),
      startTime: new Date('2026-12-11T11:30:00.000Z'),
      lunchTime: new Date('2026-12-11T15:00:00.000Z'),
      returnTime: new Date('2026-12-11T16:00:00.000Z'),
      endTime: new Date('2026-12-11T20:30:00.000Z'),
      lastActivityAt: null,
      autoEnded: true,
      autoEndConfirmedAt: null,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      timeOffs: [],
      snackBreaks: [],
    };

    const otherUserSession: WorkSessionWithTimeOffs = {
      ...autoEndedSession,
      id: '77777777-7777-7777-7777-777777777777',
      userId: OTHER_USER_ID,
      workDate: new Date('2026-12-10T00:00:00.000Z'),
    };

    const sessionRepo = buildStatefulSessionRepo([autoEndedSession, otherUserSession]);
    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: buildScheduleRepo(),
      sessionRepository: sessionRepo,
    });

    const confirmRes = await request(app).post('/api/sessions/2026-12-11/auto-end/confirm');
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.autoEnded).toBe(true);
    expect(confirmRes.body.autoEndConfirmedAt).toBe('2026-12-14T15:00:00.000Z');

    const reconcileRes = await request(app).post('/api/sessions/auto-end/reconcile');
    expect(reconcileRes.status).toBe(200);
    expect(reconcileRes.body.pendingConfirmations).toEqual([]);

    const missingRes = await request(app).post('/api/sessions/2026-12-12/auto-end/confirm');
    expect(missingRes.status).toBe(404);
    expect(missingRes.body.code).toBe('SESSION_NOT_FOUND');

    const crossUserRes = await request(app).post('/api/sessions/2026-12-10/auto-end/confirm');
    expect(crossUserRes.status).toBe(404);
    expect(crossUserRes.body.code).toBe('SESSION_NOT_FOUND');
  });

  it('PUT /api/sessions/:workDate editing endTime clears autoEnded and sets autoEndConfirmedAt so it leaves pendingConfirmations', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-14T15:00:00.000Z'));

    const autoEndedSession: WorkSessionWithTimeOffs = {
      id: SESSION_ID,
      userId: USER_ID,
      workDate: new Date('2026-12-11T00:00:00.000Z'),
      startTime: new Date('2026-12-11T11:30:00.000Z'),
      lunchTime: new Date('2026-12-11T15:00:00.000Z'),
      returnTime: new Date('2026-12-11T16:00:00.000Z'),
      endTime: new Date('2026-12-11T20:30:00.000Z'),
      lastActivityAt: null,
      autoEnded: true,
      autoEndConfirmedAt: null,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      timeOffs: [],
      snackBreaks: [],
    };

    const sessionRepo = buildStatefulSessionRepo([autoEndedSession]);
    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: buildScheduleRepo(),
      sessionRepository: sessionRepo,
    });

    const updateRes = await request(app)
      .put('/api/sessions/2026-12-11')
      .send({ endTime: '2026-12-11T20:45:00.000Z' });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.endTime).toBe('2026-12-11T20:45:00.000Z');
    expect(updateRes.body.autoEnded).toBe(false);
    expect(updateRes.body.autoEndConfirmedAt).toBe('2026-12-14T15:00:00.000Z');

    const reconcileRes = await request(app).post('/api/sessions/auto-end/reconcile');
    expect(reconcileRes.status).toBe(200);
    expect(reconcileRes.body.pendingConfirmations).toEqual([]);
  });

  it('PUT /api/sessions/:workDate rejects setting endTime with active snack break and validates completed snack bounds', async () => {
    const activeSnackSession: WorkSessionWithTimeOffs = {
      id: SESSION_ID,
      userId: USER_ID,
      workDate: new Date('2026-12-11T00:00:00.000Z'),
      startTime: new Date('2026-12-11T11:00:00.000Z'),
      lunchTime: new Date('2026-12-11T15:00:00.000Z'),
      returnTime: new Date('2026-12-11T16:00:00.000Z'),
      endTime: null,
      lastActivityAt: null,
      autoEnded: false,
      autoEndConfirmedAt: null,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      timeOffs: [],
      snackBreaks: [
        {
          id: '44444444-4444-4444-8444-444444444444',
          workSessionId: SESSION_ID,
          userId: USER_ID,
          period: SnackPeriod.AFTERNOON,
          startTime: new Date('2026-12-11T17:00:00.000Z'),
          endTime: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    };

    const sessionRepo = buildStatefulSessionRepo([activeSnackSession]);
    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: buildScheduleRepo(),
      sessionRepository: sessionRepo,
    });

    const activeRes = await request(app)
      .put('/api/sessions/2026-12-11')
      .send({ endTime: '2026-12-11T20:00:00.000Z' });

    expect(activeRes.status).toBe(400);
    expect(activeRes.body.code).toBe('SNACK_ACTIVE_BEFORE_WORK_END');
  });

  it('DELETE /api/sessions/:workDate/events/:eventKey records AuditLog when cascading snack breaks and linked time off', async () => {
    const snackId = '44444444-4444-4444-8444-444444444444';
    const delayId = '55555555-5555-4555-8555-555555555555';
    const sessionWithAfternoonSnack: WorkSessionWithTimeOffs = {
      id: SESSION_ID,
      userId: USER_ID,
      workDate: new Date('2026-12-11T00:00:00.000Z'),
      startTime: new Date('2026-12-11T11:00:00.000Z'),
      lunchTime: new Date('2026-12-11T15:00:00.000Z'),
      returnTime: new Date('2026-12-11T16:00:00.000Z'),
      endTime: null,
      lastActivityAt: null,
      autoEnded: false,
      autoEndConfirmedAt: null,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      timeOffs: [
        {
          id: delayId,
          workSessionId: SESSION_ID,
          userId: USER_ID,
          snackBreakEntryId: snackId,
          startTime: new Date('2026-12-11T17:15:00.000Z'),
          endTime: new Date('2026-12-11T17:20:00.000Z'),
          reason: 'Snack break delay',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
      snackBreaks: [
        {
          id: snackId,
          workSessionId: SESSION_ID,
          userId: USER_ID,
          period: SnackPeriod.AFTERNOON,
          startTime: new Date('2026-12-11T17:00:00.000Z'),
          endTime: new Date('2026-12-11T17:20:00.000Z'),
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    };

    const sessionRepo = buildStatefulSessionRepo([sessionWithAfternoonSnack]);
    const auditRepo: jest.Mocked<IAuditLogRepository> = {
      create: jest.fn().mockResolvedValue(undefined),
    };
    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: buildScheduleRepo(),
      sessionRepository: sessionRepo,
      auditLogRepository: auditRepo,
    });

    const clearRes = await request(app).delete('/api/sessions/2026-12-11/events/return');

    expect(clearRes.status).toBe(200);
    expect(auditRepo.create).toHaveBeenCalledTimes(2);
    const entries = auditRepo.create.mock.calls.map(call => call[0] as CreateAuditLogData);
    expect(entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          userId: USER_ID,
          entityType: 'SNACK_BREAK',
          entityId: snackId,
          action: 'DELETE',
        }),
        expect.objectContaining({
          userId: USER_ID,
          entityType: 'TIME_OFF',
          entityId: delayId,
          action: 'DELETE',
        }),
      ]),
    );
  });
});
