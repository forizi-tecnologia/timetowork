import { ScheduleType } from '@prisma/client';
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
    findCompletedUpToDate: jest.fn().mockResolvedValue([]),
    upsertSession: jest.fn(),
    clearEvents: jest.fn(),
  };
}

describe('Sessions, Time Off, and Schedule routes', () => {
  it('should return an empty virtual session when no session exists for workDate', async () => {
    const sessionRepo = buildEmptySessionRepo();

    const app = createApp({
      resolveDefaultUserId: async () => USER_ID,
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
      resolveDefaultUserId: async () => USER_ID,
      scheduleRepository: buildScheduleRepo(),
      sessionRepository: sessionRepo,
    });

    const invalidRes = await request(app)
      .put('/api/sessions/2026-12-09')
      .send({ lunchTime: '2026-12-09T11:30:00.000Z' });

    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.message).toBe('Start time must be earlier than lunch time.');

    const validRes = await request(app)
      .put('/api/sessions/2026-12-09')
      .send({ lunchTime: '2026-12-09T15:00:00.000Z' });

    expect(validRes.status).toBe(200);
    expect(validRes.body.lunchTime).toBe('2026-12-09T15:00:00.000Z');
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
      resolveDefaultUserId: async () => USER_ID,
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
    );
    expect(res.body.returnTime).toBeNull();
    expect(res.body.endTime).toBeNull();
  });

  it('should return 404 when deleting a time off entry owned by another user or missing', async () => {
    const timeOffRepo: jest.Mocked<ITimeOffRepository> = {
      create: jest.fn(),
      findByIdForUser: jest.fn().mockResolvedValue(null),
      deleteById: jest.fn(),
    };

    const app = createApp({
      resolveDefaultUserId: async () => USER_ID,
      timeOffRepository: timeOffRepo,
    });

    const res = await request(app).delete(`/api/time-off/${ENTRY_ID}`);
    expect(res.status).toBe(404);
    expect(timeOffRepo.deleteById).not.toHaveBeenCalled();
  });

  it('should save and return updated work schedule', async () => {
    const scheduleRepo = buildScheduleRepo();

    const app = createApp({
      resolveDefaultUserId: async () => USER_ID,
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
      });

    expect(res.status).toBe(200);
    expect(res.body.scheduleType).toBe('CONTINUOUS');
    expect(res.body.minLunchMinutes).toBe(0);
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
      findCompletedUpToDate: jest.fn().mockResolvedValue([completedDay1]),
    };

    const app = createApp({
      resolveDefaultUserId: async () => USER_ID,
      scheduleRepository: buildScheduleRepo(),
      sessionRepository: sessionRepo,
    });

    const res = await request(app).get('/api/sessions/balance?until=2026-12-09');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      untilDate: '2026-12-09',
      completedDays: 1,
      totalWorkedMinutes: 495,
      totalExpectedMinutes: 480,
      netMinutes: 15,
      extraMinutes: 15,
      owedMinutes: 0,
    });
  });
});
