import { ScheduleType, SnackBreakMode, type WorkSchedule } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../app';
import type { IWorkScheduleRepository } from '../modules/schedules/schedules.repository';
import type { IWorkSessionRepository } from '../modules/sessions/sessions.repository';
import type { WorkSessionWithTimeOffs } from '../modules/sessions/sessions.types';

const USER_ID = '11111111-1111-1111-1111-111111111111';
const OTHER_USER_ID = '99999999-9999-9999-9999-999999999999';

function buildSchedule(overrides: Partial<WorkSchedule> = {}): WorkSchedule {
  return {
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
    createdAt: new Date('2026-12-01T00:00:00.000Z'),
    updatedAt: new Date('2026-12-01T00:00:00.000Z'),
    ...overrides,
  };
}

function buildScheduleRepo(schedule: WorkSchedule | null = buildSchedule()): jest.Mocked<IWorkScheduleRepository> {
  return {
    findByUserId: jest.fn().mockResolvedValue(schedule),
    createDefault: jest.fn(),
    upsert: jest.fn(),
  };
}

function buildSessionRepo(
  sessions: WorkSessionWithTimeOffs[] = [],
): jest.Mocked<IWorkSessionRepository> {
  return {
    findByUserAndDate: jest.fn().mockResolvedValue(null),
    findCompletedInRange: jest.fn().mockResolvedValue([]),
    findAllInRange: jest.fn().mockResolvedValue(sessions),
    upsertSession: jest.fn(),
    clearEvents: jest.fn(),
    recordLastActivity: jest.fn().mockResolvedValue(undefined),
    findIncompleteBeforeDate: jest.fn().mockResolvedValue([]),
    findPendingAutoEndConfirmations: jest.fn().mockResolvedValue([]),
    markAutoEnded: jest.fn().mockResolvedValue(null),
    confirmAutoEnd: jest.fn().mockResolvedValue(null),
  };
}

describe('Reports routes', () => {
  it('should compute full monthly report with completed, partial, time-offs, tolerances, and non-working days', async () => {
    const saturdayOvertime: WorkSessionWithTimeOffs = {
      id: '22222222-2222-2222-2222-222222222201',
      userId: USER_ID,
      workDate: new Date('2026-12-05T00:00:00.000Z'),
      startTime: new Date('2026-12-05T12:00:00.000Z'),
      lunchTime: null,
      returnTime: null,
      endTime: new Date('2026-12-05T14:00:00.000Z'),
      lastActivityAt: null,
      autoEnded: false,
      autoEndConfirmedAt: null,
      notes: 'Weekend deploy',
      createdAt: new Date(),
      updatedAt: new Date(),
      timeOffs: [],
    };

    const mondayWithTimeOffs: WorkSessionWithTimeOffs = {
      id: '22222222-2222-2222-2222-222222222202',
      userId: USER_ID,
      workDate: new Date('2026-12-07T00:00:00.000Z'),
      startTime: new Date('2026-12-07T11:30:00.000Z'),
      lunchTime: new Date('2026-12-07T15:30:00.000Z'),
      returnTime: new Date('2026-12-07T16:30:00.000Z'),
      endTime: new Date('2026-12-07T21:30:00.000Z'),
      lastActivityAt: null,
      autoEnded: false,
      autoEndConfirmedAt: null,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      timeOffs: [
        {
          id: '33333333-3333-3333-3333-333333333301',
          workSessionId: '22222222-2222-2222-2222-222222222202',
          userId: USER_ID,
          snackBreakEntryId: null,
          startTime: new Date('2026-12-07T13:00:00.000Z'),
          endTime: new Date('2026-12-07T13:20:00.000Z'),
          reason: 'Doctor call',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: '33333333-3333-3333-3333-333333333302',
          workSessionId: '22222222-2222-2222-2222-222222222202',
          userId: USER_ID,
          snackBreakEntryId: null,
          startTime: new Date('2026-12-07T18:00:00.000Z'),
          endTime: new Date('2026-12-07T18:10:00.000Z'),
          reason: 'Break',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    };

    const tuesdayWithinTolerance: WorkSessionWithTimeOffs = {
      id: '22222222-2222-2222-2222-222222222203',
      userId: USER_ID,
      workDate: new Date('2026-12-08T00:00:00.000Z'),
      startTime: new Date('2026-12-08T11:30:00.000Z'),
      lunchTime: new Date('2026-12-08T15:30:00.000Z'),
      returnTime: new Date('2026-12-08T16:30:00.000Z'),
      endTime: new Date('2026-12-08T20:20:00.000Z'),
      lastActivityAt: null,
      autoEnded: false,
      autoEndConfirmedAt: null,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      timeOffs: [],
    };

    const wednesdayPartial: WorkSessionWithTimeOffs = {
      id: '22222222-2222-2222-2222-222222222204',
      userId: USER_ID,
      workDate: new Date('2026-12-09T00:00:00.000Z'),
      startTime: new Date('2026-12-09T11:30:00.000Z'),
      lunchTime: new Date('2026-12-09T15:00:00.000Z'),
      returnTime: null,
      endTime: null,
      lastActivityAt: null,
      autoEnded: false,
      autoEndConfirmedAt: null,
      notes: 'In progress',
      createdAt: new Date(),
      updatedAt: new Date(),
      timeOffs: [
        {
          id: '33333333-3333-3333-3333-333333333303',
          workSessionId: '22222222-2222-2222-2222-222222222204',
          userId: USER_ID,
          snackBreakEntryId: null,
          startTime: new Date('2026-12-09T12:00:00.000Z'),
          endTime: new Date('2026-12-09T12:15:00.000Z'),
          reason: 'Errand',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    };

    const scheduleRepo = buildScheduleRepo();
    const sessionRepo = buildSessionRepo([
      saturdayOvertime,
      mondayWithTimeOffs,
      tuesdayWithinTolerance,
      wednesdayPartial,
    ]);

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: scheduleRepo,
      sessionRepository: sessionRepo,
    });

    const res = await request(app).get('/api/reports/monthly?month=2026-12');

    expect(res.status).toBe(200);
    expect(res.body.month).toBe('2026-12');
    expect(res.body.schedule).toEqual({
      timezone: 'America/Sao_Paulo',
      scheduleType: 'SPLIT',
      workingDays: [1, 2, 3, 4, 5],
      expectedDailyMinutes: 480,
      minLunchMinutes: 60,
      minOvertimeMinutes: 12,
      minOwedMinutes: 12,
    });
    expect(res.body.summary).toEqual({
      completedDays: 3,
      recordedDays: 4,
      totalMorningMinutes: 655,
      totalLunchMinutes: 120,
      totalAfternoonMinutes: 520,
      totalTimeOffMinutes: 45,
      totalWorkedMinutes: 1100,
      totalExpectedMinutes: 960,
      netMinutes: 150,
      extraMinutes: 150,
      owedMinutes: 0,
    });
    expect(res.body.days).toHaveLength(4);
    expect(res.body.days[0]).toMatchObject({
      workDate: '2026-12-05',
      morningMinutes: null,
      lunchMinutes: null,
      afternoonMinutes: null,
      timeOffMinutes: 0,
      workedMinutes: 120,
      expectedMinutes: 0,
      varianceMinutes: 120,
      extraMinutes: 120,
      owedMinutes: 0,
      completed: true,
      isWorkingDay: false,
    });
    expect(res.body.days[1]).toMatchObject({
      workDate: '2026-12-07',
      morningMinutes: 220,
      lunchMinutes: 60,
      afternoonMinutes: 290,
      timeOffMinutes: 30,
      workedMinutes: 510,
      expectedMinutes: 480,
      varianceMinutes: 30,
      extraMinutes: 30,
      owedMinutes: 0,
      completed: true,
      isWorkingDay: true,
    });
    expect(res.body.days[1].timeOffs).toHaveLength(2);
    expect(res.body.days[2]).toMatchObject({
      workDate: '2026-12-08',
      morningMinutes: 240,
      lunchMinutes: 60,
      afternoonMinutes: 230,
      timeOffMinutes: 0,
      workedMinutes: 470,
      expectedMinutes: 480,
      varianceMinutes: -10,
      extraMinutes: 0,
      owedMinutes: 0,
      completed: true,
      isWorkingDay: true,
    });
    expect(res.body.days[3]).toMatchObject({
      workDate: '2026-12-09',
      morningMinutes: 195,
      lunchMinutes: null,
      afternoonMinutes: null,
      timeOffMinutes: 15,
      workedMinutes: null,
      expectedMinutes: 480,
      varianceMinutes: null,
      extraMinutes: 0,
      owedMinutes: 0,
      completed: false,
      isWorkingDay: true,
    });
  });

  it('should compute continuous schedule days without lunch or return events and aggregate owed minutes', async () => {
    const continuousDay: WorkSessionWithTimeOffs = {
      id: '22222222-2222-2222-2222-222222222205',
      userId: USER_ID,
      workDate: new Date('2026-12-10T00:00:00.000Z'),
      startTime: new Date('2026-12-10T11:30:00.000Z'),
      lunchTime: null,
      returnTime: null,
      endTime: new Date('2026-12-10T19:00:00.000Z'),
      lastActivityAt: null,
      autoEnded: false,
      autoEndConfirmedAt: null,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      timeOffs: [
        {
          id: '33333333-3333-3333-3333-333333333304',
          workSessionId: '22222222-2222-2222-2222-222222222205',
          userId: USER_ID,
          snackBreakEntryId: null,
          startTime: new Date('2026-12-10T14:00:00.000Z'),
          endTime: new Date('2026-12-10T14:30:00.000Z'),
          reason: 'Appointment',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    };

    const scheduleRepo = buildScheduleRepo(
      buildSchedule({
        scheduleType: ScheduleType.CONTINUOUS,
        expectedLunchStart: null,
        expectedLunchEnd: null,
        minLunchMinutes: 0,
      }),
    );
    const sessionRepo = buildSessionRepo([continuousDay]);

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: scheduleRepo,
      sessionRepository: sessionRepo,
    });

    const res = await request(app).get('/api/reports/monthly?month=2026-12');

    expect(res.status).toBe(200);
    expect(res.body.schedule.scheduleType).toBe('CONTINUOUS');
    expect(res.body.schedule.minLunchMinutes).toBe(0);
    expect(res.body.days).toHaveLength(1);
    expect(res.body.days[0]).toMatchObject({
      workDate: '2026-12-10',
      morningMinutes: null,
      lunchMinutes: null,
      afternoonMinutes: null,
      timeOffMinutes: 30,
      workedMinutes: 420,
      expectedMinutes: 480,
      varianceMinutes: -60,
      extraMinutes: 0,
      owedMinutes: 60,
      completed: true,
      isWorkingDay: true,
    });
    expect(res.body.summary).toEqual({
      completedDays: 1,
      recordedDays: 1,
      totalMorningMinutes: 0,
      totalLunchMinutes: 0,
      totalAfternoonMinutes: 0,
      totalTimeOffMinutes: 30,
      totalWorkedMinutes: 420,
      totalExpectedMinutes: 480,
      netMinutes: -60,
      extraMinutes: 0,
      owedMinutes: 60,
    });
  });

  it('should reject invalid month query parameters with 400 error codes', async () => {
    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: buildScheduleRepo(),
      sessionRepository: buildSessionRepo(),
    });

    const badFormatRes = await request(app).get('/api/reports/monthly?month=2026/12');
    expect(badFormatRes.status).toBe(400);
    expect(badFormatRes.body.code).toBe('SESSION_INVALID_MONTH_FORMAT');

    const badMonthRes = await request(app).get('/api/reports/monthly?month=2026-13');
    expect(badMonthRes.status).toBe(400);
    expect(badMonthRes.body.code).toBe('SESSION_INVALID_MONTH');
  });

  it('should return empty days, zeroed summary, and fallback schedule defaults when user has no schedule or sessions', async () => {
    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: buildScheduleRepo(null),
      sessionRepository: buildSessionRepo([]),
    });

    const res = await request(app).get('/api/reports/monthly?month=2026-12');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      month: '2026-12',
      schedule: {
        timezone: 'America/Sao_Paulo',
        scheduleType: 'SPLIT',
        workingDays: [1, 2, 3, 4, 5],
        expectedDailyMinutes: 480,
        minLunchMinutes: 60,
        minOvertimeMinutes: 12,
        minOwedMinutes: 12,
      },
      summary: {
        completedDays: 0,
        recordedDays: 0,
        totalMorningMinutes: 0,
        totalLunchMinutes: 0,
        totalAfternoonMinutes: 0,
        totalTimeOffMinutes: 0,
        totalWorkedMinutes: 0,
        totalExpectedMinutes: 0,
        netMinutes: 0,
        extraMinutes: 0,
        owedMinutes: 0,
      },
      days: [],
    });
  });

  it('should isolate queries to authenticated req.userId and default missing month to current month', async () => {
    const scheduleRepo = buildScheduleRepo();
    const sessionRepo = buildSessionRepo([]);
    const expectedCurrentMonth = new Date().toISOString().slice(0, 7);

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: scheduleRepo,
      sessionRepository: sessionRepo,
    });

    const res = await request(app).get(`/api/reports/monthly?userId=${OTHER_USER_ID}`);

    expect(res.status).toBe(200);
    expect(res.body.month).toBe(expectedCurrentMonth);
    expect(scheduleRepo.findByUserId).toHaveBeenCalledWith(USER_ID);
    expect(sessionRepo.findAllInRange).toHaveBeenCalledWith(
      USER_ID,
      expect.any(Date),
      expect.any(Date),
    );
  });

  it('should truncate sub-minute seconds so report durations match displayed HH:MM times', async () => {
    const mondayWithSeconds: WorkSessionWithTimeOffs = {
      id: '22222222-2222-2222-2222-222222222214',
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
          id: '33333333-3333-3333-3333-333333333314',
          workSessionId: '22222222-2222-2222-2222-222222222214',
          userId: USER_ID,
          snackBreakEntryId: null,
          startTime: new Date('2026-12-14T12:00:00.000Z'),
          endTime: new Date('2026-12-14T12:38:00.000Z'),
          reason: 'Break',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    };

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: buildScheduleRepo(),
      sessionRepository: buildSessionRepo([mondayWithSeconds]),
    });

    const res = await request(app).get('/api/reports/monthly?month=2026-12');

    expect(res.status).toBe(200);
    expect(res.body.days).toHaveLength(1);
    expect(res.body.days[0]).toMatchObject({
      workDate: '2026-12-14',
      morningMinutes: 257,
      lunchMinutes: 60,
      afternoonMinutes: 343,
      timeOffMinutes: 38,
      workedMinutes: 600,
      expectedMinutes: 480,
      varianceMinutes: 120,
      extraMinutes: 120,
      owedMinutes: 0,
    });
    expect(res.body.summary).toMatchObject({
      totalWorkedMinutes: 600,
      extraMinutes: 120,
      owedMinutes: 0,
    });
  });

  it('should return 401 when unauthenticated', async () => {
    const app = createApp({
      scheduleRepository: buildScheduleRepo(),
      sessionRepository: buildSessionRepo(),
    });

    const res = await request(app).get('/api/reports/monthly?month=2026-12');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('UNAUTHORIZED');
  });
});
