import { ScheduleType, SnackBreakMode, type WorkSchedule } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../app';
import type { IWorkScheduleRepository } from '../modules/schedules/schedules.repository';

const USER_ID = '11111111-1111-1111-1111-111111111111';

function buildSchedule(overrides: Partial<WorkSchedule> = {}): WorkSchedule {
  return {
    id: '44444444-4444-4444-4444-444444444444',
    userId: USER_ID,
    timezone: 'America/Sao_Paulo',
    scheduleType: ScheduleType.SPLIT,
    workingDays: [1, 2, 3, 4, 5],
    expectedStartTime: '09:00',
    expectedLunchStart: '13:00',
    expectedLunchEnd: '14:00',
    expectedEndTime: '18:00',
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

function buildScheduleRepo(
  existing: WorkSchedule | null = buildSchedule(),
): jest.Mocked<IWorkScheduleRepository> {
  const fallback = buildSchedule();

  return {
    findByUserId: jest.fn().mockResolvedValue(existing),
    createDefault: jest.fn().mockResolvedValue(fallback),
    upsert: jest.fn().mockImplementation(async (userId, data) => ({
      ...fallback,
      userId,
      ...data,
    })),
  };
}

function baseUpdatePayload() {
  return {
    timezone: 'America/Sao_Paulo',
    scheduleType: ScheduleType.SPLIT,
    workingDays: [1, 2, 3, 4, 5],
    expectedStartTime: '09:00',
    expectedLunchStart: '13:00',
    expectedLunchEnd: '14:00',
    expectedEndTime: '18:00',
    expectedDailyMinutes: 480,
    minLunchMinutes: 60,
    minOvertimeMinutes: 12,
    minOwedMinutes: 12,
  };
}

describe('Schedule routes (/api/schedule)', () => {
  it('should create and return default schedule with snackBreakMode TWO_PERIODS and snackBreakMinutes 15 when none exists', async () => {
    const scheduleRepo = buildScheduleRepo(null);
    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: scheduleRepo,
    });

    const res = await request(app).get('/api/schedule');

    expect(res.status).toBe(200);
    expect(scheduleRepo.findByUserId).toHaveBeenCalledWith(USER_ID);
    expect(scheduleRepo.createDefault).toHaveBeenCalledWith(USER_ID);
    expect(res.body).toMatchObject({
      snackBreakMode: SnackBreakMode.TWO_PERIODS,
      snackBreakMinutes: 15,
    });
  });

  it('should return existing schedule including snackBreakMode and snackBreakMinutes', async () => {
    const scheduleRepo = buildScheduleRepo(
      buildSchedule({
        snackBreakMode: SnackBreakMode.SINGLE_PERIOD,
        snackBreakMinutes: 20,
      }),
    );
    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: scheduleRepo,
    });

    const res = await request(app).get('/api/schedule');

    expect(res.status).toBe(200);
    expect(scheduleRepo.createDefault).not.toHaveBeenCalled();
    expect(res.body).toMatchObject({
      snackBreakMode: SnackBreakMode.SINGLE_PERIOD,
      snackBreakMinutes: 20,
    });
  });

  it('should default snackBreakMode to TWO_PERIODS and snackBreakMinutes to 15 when omitted on PUT', async () => {
    const scheduleRepo = buildScheduleRepo();
    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: scheduleRepo,
    });

    const res = await request(app)
      .put('/api/schedule')
      .send({
        ...baseUpdatePayload(),
        userId: '99999999-9999-9999-9999-999999999999',
      });

    expect(res.status).toBe(200);
    expect(scheduleRepo.upsert).toHaveBeenCalledWith(
      USER_ID,
      expect.objectContaining({
        snackBreakMode: SnackBreakMode.TWO_PERIODS,
        snackBreakMinutes: 15,
      }),
    );
    expect(res.body.snackBreakMode).toBe(SnackBreakMode.TWO_PERIODS);
    expect(res.body.snackBreakMinutes).toBe(15);
  });

  it('should update snackBreakMode to SINGLE_PERIOD and accept boundary snackBreakMinutes values (0 and 120)', async () => {
    const scheduleRepo = buildScheduleRepo();
    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: scheduleRepo,
    });

    const zeroRes = await request(app)
      .put('/api/schedule')
      .send({
        ...baseUpdatePayload(),
        snackBreakMode: SnackBreakMode.SINGLE_PERIOD,
        snackBreakMinutes: 0,
      });

    expect(zeroRes.status).toBe(200);
    expect(zeroRes.body.snackBreakMode).toBe(SnackBreakMode.SINGLE_PERIOD);
    expect(zeroRes.body.snackBreakMinutes).toBe(0);

    const maxRes = await request(app)
      .put('/api/schedule')
      .send({
        ...baseUpdatePayload(),
        snackBreakMode: SnackBreakMode.SINGLE_PERIOD,
        snackBreakMinutes: 120,
      });

    expect(maxRes.status).toBe(200);
    expect(maxRes.body.snackBreakMode).toBe(SnackBreakMode.SINGLE_PERIOD);
    expect(maxRes.body.snackBreakMinutes).toBe(120);
  });

  it('should reject invalid snackBreakMode with 400 SCHEDULE_INVALID_SNACK_MODE', async () => {
    const scheduleRepo = buildScheduleRepo();
    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: scheduleRepo,
    });

    const invalidStringRes = await request(app)
      .put('/api/schedule')
      .send({
        ...baseUpdatePayload(),
        snackBreakMode: 'THREE_PERIODS',
      });

    expect(invalidStringRes.status).toBe(400);
    expect(invalidStringRes.body).toEqual({
      message: 'Snack break mode must be TWO_PERIODS or SINGLE_PERIOD.',
      code: 'SCHEDULE_INVALID_SNACK_MODE',
    });

    const nullRes = await request(app)
      .put('/api/schedule')
      .send({
        ...baseUpdatePayload(),
        snackBreakMode: null,
      });

    expect(nullRes.status).toBe(400);
    expect(nullRes.body.code).toBe('SCHEDULE_INVALID_SNACK_MODE');
    expect(scheduleRepo.upsert).not.toHaveBeenCalled();
  });

  it('should reject out-of-range or non-integer snackBreakMinutes with 400 SCHEDULE_INVALID_SNACK_MINUTES', async () => {
    const scheduleRepo = buildScheduleRepo();
    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: scheduleRepo,
    });

    const negativeRes = await request(app)
      .put('/api/schedule')
      .send({
        ...baseUpdatePayload(),
        snackBreakMinutes: -1,
      });

    expect(negativeRes.status).toBe(400);
    expect(negativeRes.body).toEqual({
      message: 'Snack break duration must be between 0 and 120 minutes.',
      code: 'SCHEDULE_INVALID_SNACK_MINUTES',
    });

    const overMaxRes = await request(app)
      .put('/api/schedule')
      .send({
        ...baseUpdatePayload(),
        snackBreakMinutes: 121,
      });

    expect(overMaxRes.status).toBe(400);
    expect(overMaxRes.body.code).toBe('SCHEDULE_INVALID_SNACK_MINUTES');

    const floatRes = await request(app)
      .put('/api/schedule')
      .send({
        ...baseUpdatePayload(),
        snackBreakMinutes: 15.5,
      });

    expect(floatRes.status).toBe(400);
    expect(floatRes.body.code).toBe('SCHEDULE_INVALID_SNACK_MINUTES');
    expect(scheduleRepo.upsert).not.toHaveBeenCalled();
  });

  it('should reject non-string HH:MM values and non-number coerced minutes with 400 instead of 500', async () => {
    const scheduleRepo = buildScheduleRepo();
    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      scheduleRepository: scheduleRepo,
    });

    const arrayTimeRes = await request(app)
      .put('/api/schedule')
      .send({
        ...baseUpdatePayload(),
        expectedStartTime: ['09:00'],
      });

    expect(arrayTimeRes.status).toBe(400);
    expect(arrayTimeRes.body.code).toBe('SCHEDULE_INVALID_START_TIME');

    const nullMinutesRes = await request(app)
      .put('/api/schedule')
      .send({
        ...baseUpdatePayload(),
        snackBreakMinutes: null,
      });

    expect(nullMinutesRes.status).toBe(400);
    expect(nullMinutesRes.body.code).toBe('SCHEDULE_INVALID_SNACK_MINUTES');

    const boolDailyRes = await request(app)
      .put('/api/schedule')
      .send({
        ...baseUpdatePayload(),
        expectedDailyMinutes: true,
      });

    expect(boolDailyRes.status).toBe(400);
    expect(boolDailyRes.body.code).toBe('SCHEDULE_INVALID_DAILY_MINUTES');
    expect(scheduleRepo.upsert).not.toHaveBeenCalled();
  });
});
