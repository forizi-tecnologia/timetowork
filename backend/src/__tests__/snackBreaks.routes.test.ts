import type { Prisma } from '@prisma/client';
import { ScheduleType, SnackBreakMode, SnackPeriod, type SnackBreakEntry, type TimeOffEntry } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../app';
import type { ITransactionManager } from '../shared/database/transaction';
import type { CreateAuditLogData, IAuditLogRepository } from '../modules/audit/audit.repository';
import type { IWorkScheduleRepository } from '../modules/schedules/schedules.repository';
import type { IWorkSessionRepository } from '../modules/sessions/sessions.repository';
import type { WorkSessionWithTimeOffs } from '../modules/sessions/sessions.types';
import type {
  ISnackBreakRepository,
  SnackBreakWithRelations,
} from '../modules/snack-breaks/snack-breaks.repository';
import type { ITimeOffRepository } from '../modules/time-off/time-off.repository';

const USER_ID = '11111111-1111-1111-1111-111111111111';
const OTHER_USER_ID = '99999999-9999-9999-9999-999999999999';
const SESSION_ID = '22222222-2222-2222-2222-222222222222';
const SNACK_ID = '33333333-3333-3333-3333-333333333333';
const SNACK_ID_2 = '44444444-4444-4444-4444-444444444444';
const TIME_OFF_ID = '55555555-5555-5555-5555-555555555555';
const OTHER_TIME_OFF_ID = '66666666-6666-6666-6666-666666666666';

function buildScheduleRepo(
  snackBreakMode: SnackBreakMode = SnackBreakMode.TWO_PERIODS,
  snackBreakMinutes = 15,
): jest.Mocked<IWorkScheduleRepository> {
  const schedule = {
    id: '77777777-7777-7777-7777-777777777777',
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
    snackBreakMode,
    snackBreakMinutes,
    minOvertimeMinutes: 12,
    minOwedMinutes: 12,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  return {
    findByUserId: jest.fn().mockResolvedValue(schedule),
    createDefault: jest.fn().mockResolvedValue(schedule),
    upsert: jest.fn().mockResolvedValue(schedule),
  };
}

function buildSession(overrides: Partial<WorkSessionWithTimeOffs> = {}): WorkSessionWithTimeOffs {
  return {
    id: SESSION_ID,
    userId: USER_ID,
    workDate: new Date('2026-12-10T00:00:00.000Z'),
    startTime: new Date('2026-12-10T11:00:00.000Z'),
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
    snackBreaks: [],
    ...overrides,
  };
}

function buildSessionRepo(session: WorkSessionWithTimeOffs | null): jest.Mocked<IWorkSessionRepository> {
  return {
    findByUserAndDate: jest.fn().mockResolvedValue(session),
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

function buildAuditRepo(): jest.Mocked<IAuditLogRepository> {
  return {
    create: jest.fn().mockResolvedValue(undefined),
  };
}

function buildSnackRepo(
  initialSnacks: SnackBreakEntry[] = [],
  initialTimeOffs: TimeOffEntry[] = [],
  sessionRef?: WorkSessionWithTimeOffs,
): jest.Mocked<ISnackBreakRepository> {
  const snacks = [...initialSnacks];
  const timeOffs = [...initialTimeOffs];

  if (sessionRef) sessionRef.snackBreaks = snacks;

  return {
    findBySessionId: jest.fn().mockImplementation(async (workSessionId, userId) =>
      snacks.filter(s => s.workSessionId === workSessionId && s.userId === userId),
    ),
    findByIdForUser: jest.fn().mockImplementation(async (id, userId) => {
      const snack = snacks.find(s => s.id === id && s.userId === userId);
      if (!snack || !sessionRef) return null;

      return {
        ...snack,
        workSession: {
          ...sessionRef,
          timeOffs: [...timeOffs],
        },
        timeOffEntry: timeOffs.find(t => t.snackBreakEntryId === snack.id) ?? null,
      } satisfies SnackBreakWithRelations;
    }),
    create: jest.fn().mockImplementation(async data => {
      const created: SnackBreakEntry = {
        id: snacks.length === 0 ? SNACK_ID : SNACK_ID_2,
        workSessionId: data.workSessionId,
        userId: data.userId,
        period: data.period,
        startTime: data.startTime,
        endTime: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      snacks.push(created);
      return created;
    }),
    stopWithOptionalDelay: jest.fn().mockImplementation(async (id, userId, endTime, delayTimeOff) => {
      const snack = snacks.find(s => s.id === id && s.userId === userId)!;
      snack.endTime = endTime;
      snack.updatedAt = new Date();

      let generatedTimeOff: TimeOffEntry | null = null;

      if (delayTimeOff) {
        generatedTimeOff = {
          id: TIME_OFF_ID,
          workSessionId: delayTimeOff.workSessionId,
          userId,
          snackBreakEntryId: id,
          startTime: delayTimeOff.startTime,
          endTime: delayTimeOff.endTime,
          reason: delayTimeOff.reason,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        timeOffs.push(generatedTimeOff);
      }

      return { snackBreak: { ...snack }, generatedTimeOff };
    }),
    updateWithOptionalDelay: jest.fn().mockImplementation(async (id, userId, data, delayTimeOff) => {
      const snack = snacks.find(s => s.id === id && s.userId === userId)!;

      if (data.period) snack.period = data.period;

      snack.startTime = data.startTime;
      snack.endTime = data.endTime;
      snack.updatedAt = new Date();

      const existingIdx = timeOffs.findIndex(t => t.snackBreakEntryId === id && t.userId === userId);

      if (!delayTimeOff) {
        if (existingIdx !== -1) timeOffs.splice(existingIdx, 1);

        return { snackBreak: { ...snack }, generatedTimeOff: null };
      }

      let generatedTimeOff: TimeOffEntry;

      if (existingIdx !== -1) {
        generatedTimeOff = {
          ...timeOffs[existingIdx],
          startTime: delayTimeOff.startTime,
          endTime: delayTimeOff.endTime,
          reason: delayTimeOff.reason,
          updatedAt: new Date(),
        };
        timeOffs[existingIdx] = generatedTimeOff;
      } else {
        generatedTimeOff = {
          id: TIME_OFF_ID,
          workSessionId: delayTimeOff.workSessionId,
          userId,
          snackBreakEntryId: id,
          startTime: delayTimeOff.startTime,
          endTime: delayTimeOff.endTime,
          reason: delayTimeOff.reason,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        timeOffs.push(generatedTimeOff);
      }

      return { snackBreak: { ...snack }, generatedTimeOff };
    }),
    deleteWithLinkedTimeOff: jest.fn().mockImplementation(async (id, userId) => {
      const timeOffIdx = timeOffs.findIndex(t => t.snackBreakEntryId === id && t.userId === userId);

      if (timeOffIdx !== -1) timeOffs.splice(timeOffIdx, 1);

      const snackIdx = snacks.findIndex(s => s.id === id && s.userId === userId);

      if (snackIdx !== -1) snacks.splice(snackIdx, 1);
    }),
  };
}

describe('Snack Breaks & AuditLog routes', () => {
  it('should auto-assign MORNING and AFTERNOON periods under TWO_PERIODS and enforce per-period limits', async () => {
    const session = buildSession({
      startTime: new Date('2026-12-10T11:00:00.000Z'),
    });
    const sessionRepo = buildSessionRepo(session);
    const snackRepo = buildSnackRepo([], [], session);
    const scheduleRepo = buildScheduleRepo(SnackBreakMode.TWO_PERIODS, 15);

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      sessionRepository: sessionRepo,
      snackBreakRepository: snackRepo,
      scheduleRepository: scheduleRepo,
      auditLogRepository: buildAuditRepo(),
    });

    const morningRes = await request(app)
      .post('/api/sessions/2026-12-10/snack-breaks/start')
      .send({ startTime: '2026-12-10T12:00:00.000Z' });

    expect(morningRes.status).toBe(201);
    expect(morningRes.body.snackBreak.period).toBe(SnackPeriod.MORNING);

    const activeConflictRes = await request(app)
      .post('/api/sessions/2026-12-10/snack-breaks/start')
      .send({ startTime: '2026-12-10T12:05:00.000Z' });

    expect(activeConflictRes.status).toBe(409);
    expect(activeConflictRes.body.code).toBe('SNACK_ALREADY_ACTIVE');

    const stopMorningRes = await request(app)
      .post(`/api/sessions/2026-12-10/snack-breaks/${SNACK_ID}/stop`)
      .send({ stopTime: '2026-12-10T12:12:00.000Z' });

    expect(stopMorningRes.status).toBe(200);
    expect(stopMorningRes.body.generatedTimeOff).toBeNull();

    const duplicateMorningRes = await request(app)
      .post('/api/sessions/2026-12-10/snack-breaks/start')
      .send({ startTime: '2026-12-10T12:30:00.000Z' });

    expect(duplicateMorningRes.status).toBe(409);
    expect(duplicateMorningRes.body.code).toBe('SNACK_PERIOD_ALREADY_USED');

    session.lunchTime = new Date('2026-12-10T15:00:00.000Z');
    session.returnTime = new Date('2026-12-10T16:00:00.000Z');

    const afternoonRes = await request(app)
      .post('/api/sessions/2026-12-10/snack-breaks/start')
      .send({ startTime: '2026-12-10T17:30:00.000Z' });

    expect(afternoonRes.status).toBe(201);
    expect(afternoonRes.body.snackBreak.period).toBe(SnackPeriod.AFTERNOON);
  });

  it('should enforce SINGLE_PERIOD mode across morning and afternoon', async () => {
    const existingMorning: SnackBreakEntry = {
      id: SNACK_ID,
      workSessionId: SESSION_ID,
      userId: USER_ID,
      period: SnackPeriod.MORNING,
      startTime: new Date('2026-12-10T12:00:00.000Z'),
      endTime: new Date('2026-12-10T12:10:00.000Z'),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const session = buildSession({
      startTime: new Date('2026-12-10T11:00:00.000Z'),
      lunchTime: new Date('2026-12-10T15:00:00.000Z'),
      returnTime: new Date('2026-12-10T16:00:00.000Z'),
    });
    const snackRepo = buildSnackRepo([existingMorning], [], session);

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      sessionRepository: buildSessionRepo(session),
      snackBreakRepository: snackRepo,
      scheduleRepository: buildScheduleRepo(SnackBreakMode.SINGLE_PERIOD, 15),
      auditLogRepository: buildAuditRepo(),
    });

    const res = await request(app)
      .post('/api/sessions/2026-12-10/snack-breaks/start')
      .send({ startTime: '2026-12-10T17:00:00.000Z' });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('SNACK_SINGLE_PERIOD_LIMIT');
  });

  it('should reject starting a snack break when not started, during lunch, or after endTime', async () => {
    const sessionRepo = buildSessionRepo(null);

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      sessionRepository: sessionRepo,
      snackBreakRepository: buildSnackRepo([]),
      scheduleRepository: buildScheduleRepo(),
      auditLogRepository: buildAuditRepo(),
    });

    const noStartRes = await request(app)
      .post('/api/sessions/2026-12-10/snack-breaks/start')
      .send({ startTime: '2026-12-10T12:00:00.000Z' });

    expect(noStartRes.status).toBe(400);
    expect(noStartRes.body.code).toBe('SNACK_WORK_START_REQUIRED');

    sessionRepo.findByUserAndDate.mockResolvedValueOnce(
      buildSession({
        startTime: new Date('2026-12-10T11:00:00.000Z'),
        lunchTime: new Date('2026-12-10T15:00:00.000Z'),
        returnTime: null,
      }),
    );

    const lunchRes = await request(app)
      .post('/api/sessions/2026-12-10/snack-breaks/start')
      .send({ startTime: '2026-12-10T15:10:00.000Z' });

    expect(lunchRes.status).toBe(400);
    expect(lunchRes.body.code).toBe('SNACK_DURING_LUNCH');

    sessionRepo.findByUserAndDate.mockResolvedValueOnce(
      buildSession({
        startTime: new Date('2026-12-10T11:00:00.000Z'),
        lunchTime: new Date('2026-12-10T15:00:00.000Z'),
        returnTime: new Date('2026-12-10T16:00:00.000Z'),
        endTime: new Date('2026-12-10T20:00:00.000Z'),
      }),
    );

    const afterEndRes = await request(app)
      .post('/api/sessions/2026-12-10/snack-breaks/start')
      .send({ startTime: '2026-12-10T20:10:00.000Z' });

    expect(afterEndRes.status).toBe(400);
    expect(afterEndRes.body.code).toBe('SNACK_AFTER_WORK_END');
  });

  it('should create TimeOffEntry only for excess minutes when stop exceeds allowance', async () => {
    const activeSnack: SnackBreakEntry = {
      id: SNACK_ID,
      workSessionId: SESSION_ID,
      userId: USER_ID,
      period: SnackPeriod.MORNING,
      startTime: new Date('2026-12-10T12:00:00.000Z'),
      endTime: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const session = buildSession({
      startTime: new Date('2026-12-10T11:00:00.000Z'),
    });
    const snackRepo = buildSnackRepo([activeSnack], [], session);

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      sessionRepository: buildSessionRepo(session),
      snackBreakRepository: snackRepo,
      scheduleRepository: buildScheduleRepo(SnackBreakMode.TWO_PERIODS, 15),
      auditLogRepository: buildAuditRepo(),
    });

    const stopRes = await request(app)
      .post(`/api/sessions/2026-12-10/snack-breaks/${SNACK_ID}/stop`)
      .send({ stopTime: '2026-12-10T12:18:00.000Z' });

    expect(stopRes.status).toBe(200);
    expect(stopRes.body.snackBreak.endTime).toBe('2026-12-10T12:18:00.000Z');
    expect(stopRes.body.generatedTimeOff).toEqual({
      id: TIME_OFF_ID,
      workSessionId: SESSION_ID,
      snackBreakEntryId: SNACK_ID,
      startTime: '2026-12-10T12:15:00.000Z',
      endTime: '2026-12-10T12:18:00.000Z',
      reason: 'Snack break delay',
    });
  });

  it('should handle PATCH updates (18m -> 12m deletes TimeOffEntry, 12m -> 20m creates 5m TimeOffEntry) and record AuditLog', async () => {
    const existingSnack: SnackBreakEntry = {
      id: SNACK_ID,
      workSessionId: SESSION_ID,
      userId: USER_ID,
      period: SnackPeriod.MORNING,
      startTime: new Date('2026-12-10T12:00:00.000Z'),
      endTime: new Date('2026-12-10T12:18:00.000Z'),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const linkedTimeOff: TimeOffEntry = {
      id: TIME_OFF_ID,
      workSessionId: SESSION_ID,
      userId: USER_ID,
      snackBreakEntryId: SNACK_ID,
      startTime: new Date('2026-12-10T12:15:00.000Z'),
      endTime: new Date('2026-12-10T12:18:00.000Z'),
      reason: 'Snack break delay',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const session = buildSession({
      startTime: new Date('2026-12-10T11:00:00.000Z'),
      lunchTime: new Date('2026-12-10T15:00:00.000Z'),
    });
    const snackRepo = buildSnackRepo([existingSnack], [linkedTimeOff], session);
    const auditRepo = buildAuditRepo();

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      sessionRepository: buildSessionRepo(session),
      snackBreakRepository: snackRepo,
      scheduleRepository: buildScheduleRepo(SnackBreakMode.TWO_PERIODS, 15),
      auditLogRepository: auditRepo,
    });

    const reduceRes = await request(app)
      .patch(`/api/snack-breaks/${SNACK_ID}`)
      .send({
        startTime: '2026-12-10T12:00:00.000Z',
        endTime: '2026-12-10T12:12:00.000Z',
      });

    expect(reduceRes.status).toBe(200);
    expect(reduceRes.body.generatedTimeOff).toBeNull();
    expect(auditRepo.create).toHaveBeenCalledTimes(1);
    const firstAuditArg = auditRepo.create.mock.calls[0][0] as CreateAuditLogData;
    expect(firstAuditArg.entityType).toBe('SNACK_BREAK');
    expect(firstAuditArg.entityId).toBe(SNACK_ID);
    expect(firstAuditArg.action).toBe('UPDATE');
    expect(firstAuditArg.beforeData).toMatchObject({
      endTime: '2026-12-10T12:18:00.000Z',
    });
    expect(firstAuditArg.afterData).toMatchObject({
      endTime: '2026-12-10T12:12:00.000Z',
      generatedTimeOff: null,
    });

    const extendRes = await request(app)
      .patch(`/api/snack-breaks/${SNACK_ID}`)
      .send({
        startTime: '2026-12-10T12:00:00.000Z',
        endTime: '2026-12-10T12:20:00.000Z',
      });

    expect(extendRes.status).toBe(200);
    expect(extendRes.body.generatedTimeOff).toEqual({
      id: TIME_OFF_ID,
      workSessionId: SESSION_ID,
      snackBreakEntryId: SNACK_ID,
      startTime: '2026-12-10T12:15:00.000Z',
      endTime: '2026-12-10T12:20:00.000Z',
      reason: 'Snack break delay',
    });
    expect(auditRepo.create).toHaveBeenCalledTimes(2);
    expect(auditRepo.create.mock.calls[1][0].action).toBe('UPDATE');
  });

  it('should validate range, period bounds, and non-linked time-off overlap on PATCH', async () => {
    const existingSnack: SnackBreakEntry = {
      id: SNACK_ID,
      workSessionId: SESSION_ID,
      userId: USER_ID,
      period: SnackPeriod.MORNING,
      startTime: new Date('2026-12-10T12:00:00.000Z'),
      endTime: new Date('2026-12-10T12:18:00.000Z'),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const linkedTimeOff: TimeOffEntry = {
      id: TIME_OFF_ID,
      workSessionId: SESSION_ID,
      userId: USER_ID,
      snackBreakEntryId: SNACK_ID,
      startTime: new Date('2026-12-10T12:15:00.000Z'),
      endTime: new Date('2026-12-10T12:18:00.000Z'),
      reason: 'Snack break delay',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const unrelatedTimeOff: TimeOffEntry = {
      id: OTHER_TIME_OFF_ID,
      workSessionId: SESSION_ID,
      userId: USER_ID,
      snackBreakEntryId: null,
      startTime: new Date('2026-12-10T13:00:00.000Z'),
      endTime: new Date('2026-12-10T13:30:00.000Z'),
      reason: 'Errand',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const session = buildSession({
      startTime: new Date('2026-12-10T11:00:00.000Z'),
      lunchTime: new Date('2026-12-10T15:00:00.000Z'),
    });
    const snackRepo = buildSnackRepo([existingSnack], [linkedTimeOff, unrelatedTimeOff], session);

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      sessionRepository: buildSessionRepo(session),
      snackBreakRepository: snackRepo,
      scheduleRepository: buildScheduleRepo(),
      auditLogRepository: buildAuditRepo(),
    });

    const invalidRangeRes = await request(app)
      .patch(`/api/snack-breaks/${SNACK_ID}`)
      .send({
        startTime: '2026-12-10T12:20:00.000Z',
        endTime: '2026-12-10T12:20:00.000Z',
      });

    expect(invalidRangeRes.status).toBe(400);
    expect(invalidRangeRes.body.code).toBe('SNACK_INVALID_RANGE');

    const outOfBoundsRes = await request(app)
      .patch(`/api/snack-breaks/${SNACK_ID}`)
      .send({
        startTime: '2026-12-10T14:50:00.000Z',
        endTime: '2026-12-10T15:05:00.000Z',
      });

    expect(outOfBoundsRes.status).toBe(400);
    expect(outOfBoundsRes.body.code).toBe('SNACK_MORNING_BEFORE_LUNCH');

    const overlapRes = await request(app)
      .patch(`/api/snack-breaks/${SNACK_ID}`)
      .send({
        startTime: '2026-12-10T12:55:00.000Z',
        endTime: '2026-12-10T13:10:00.000Z',
      });

    expect(overlapRes.status).toBe(400);
    expect(overlapRes.body.code).toBe('SNACK_OVERLAP_TIME_OFF');
  });

  it('should delete snack break + linked TimeOffEntry and record AuditLog on DELETE', async () => {
    const existingSnack: SnackBreakEntry = {
      id: SNACK_ID,
      workSessionId: SESSION_ID,
      userId: USER_ID,
      period: SnackPeriod.MORNING,
      startTime: new Date('2026-12-10T12:00:00.000Z'),
      endTime: new Date('2026-12-10T12:18:00.000Z'),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const linkedTimeOff: TimeOffEntry = {
      id: TIME_OFF_ID,
      workSessionId: SESSION_ID,
      userId: USER_ID,
      snackBreakEntryId: SNACK_ID,
      startTime: new Date('2026-12-10T12:15:00.000Z'),
      endTime: new Date('2026-12-10T12:18:00.000Z'),
      reason: 'Snack break delay',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const session = buildSession();
    const snackRepo = buildSnackRepo([existingSnack], [linkedTimeOff], session);
    const auditRepo = buildAuditRepo();

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      sessionRepository: buildSessionRepo(session),
      snackBreakRepository: snackRepo,
      scheduleRepository: buildScheduleRepo(),
      auditLogRepository: auditRepo,
    });

    const res = await request(app).delete(`/api/snack-breaks/${SNACK_ID}`);

    expect(res.status).toBe(204);
    expect(snackRepo.deleteWithLinkedTimeOff).toHaveBeenCalledWith(SNACK_ID, USER_ID);
    expect(auditRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: USER_ID,
        entityType: 'SNACK_BREAK',
        entityId: SNACK_ID,
        action: 'DELETE',
        afterData: null,
      }),
    );
  });

  it('should write AuditLog when updating or deleting a snack-linked TimeOffEntry via /api/time-off/:id', async () => {
    const linkedTimeOff: TimeOffEntry = {
      id: TIME_OFF_ID,
      workSessionId: SESSION_ID,
      userId: USER_ID,
      snackBreakEntryId: SNACK_ID,
      startTime: new Date('2026-12-10T12:15:00.000Z'),
      endTime: new Date('2026-12-10T12:18:00.000Z'),
      reason: 'Snack break delay',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const session = buildSession({
      startTime: new Date('2026-12-10T11:00:00.000Z'),
      timeOffs: [linkedTimeOff],
    });
    const timeOffRepo: jest.Mocked<ITimeOffRepository> = {
      create: jest.fn(),
      findByIdForUser: jest.fn().mockResolvedValue({
        ...linkedTimeOff,
        workSession: session,
      }),
      update: jest.fn().mockResolvedValue({
        ...linkedTimeOff,
        endTime: new Date('2026-12-10T12:20:00.000Z'),
        reason: 'Manual adjustment',
      }),
      deleteById: jest.fn().mockResolvedValue(undefined),
    };
    const auditRepo = buildAuditRepo();

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      timeOffRepository: timeOffRepo,
      auditLogRepository: auditRepo,
    });

    const patchRes = await request(app).patch(`/api/time-off/${TIME_OFF_ID}`).send({
      startTime: '2026-12-10T12:15:00.000Z',
      endTime: '2026-12-10T12:20:00.000Z',
      reason: 'Manual adjustment',
    });

    expect(patchRes.status).toBe(200);
    expect(auditRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: USER_ID,
        entityType: 'TIME_OFF',
        entityId: TIME_OFF_ID,
        action: 'UPDATE',
      }),
    );

    const deleteRes = await request(app).delete(`/api/time-off/${TIME_OFF_ID}`);

    expect(deleteRes.status).toBe(204);
    expect(auditRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: USER_ID,
        entityType: 'TIME_OFF',
        entityId: TIME_OFF_ID,
        action: 'DELETE',
        afterData: null,
      }),
    );
  });

  it('should enforce strict userId isolation with 404 for another user', async () => {
    const existingSnack: SnackBreakEntry = {
      id: SNACK_ID,
      workSessionId: SESSION_ID,
      userId: USER_ID,
      period: SnackPeriod.MORNING,
      startTime: new Date('2026-12-10T12:00:00.000Z'),
      endTime: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const session = buildSession();
    const snackRepo = buildSnackRepo([existingSnack], [], session);

    const app = createApp({
      resolveTestUserId: async () => OTHER_USER_ID,
      sessionRepository: buildSessionRepo(null),
      snackBreakRepository: snackRepo,
      scheduleRepository: buildScheduleRepo(),
      auditLogRepository: buildAuditRepo(),
    });

    const stopRes = await request(app)
      .post(`/api/sessions/2026-12-10/snack-breaks/${SNACK_ID}/stop`)
      .send({ stopTime: '2026-12-10T12:10:00.000Z' });
    expect(stopRes.status).toBe(404);
    expect(stopRes.body.code).toBe('SNACK_BREAK_NOT_FOUND');

    const patchRes = await request(app)
      .patch(`/api/snack-breaks/${SNACK_ID}`)
      .send({
        startTime: '2026-12-10T12:00:00.000Z',
        endTime: '2026-12-10T12:10:00.000Z',
      });
    expect(patchRes.status).toBe(404);

    const deleteRes = await request(app).delete(`/api/snack-breaks/${SNACK_ID}`);
    expect(deleteRes.status).toBe(404);
  });

  it('should reclassify snack break period to MORNING when PATCH moves times before lunch', async () => {
    const existingSnack: SnackBreakEntry = {
      id: SNACK_ID,
      workSessionId: SESSION_ID,
      userId: USER_ID,
      period: SnackPeriod.AFTERNOON,
      startTime: new Date('2026-12-11T17:00:00.000Z'),
      endTime: new Date('2026-12-11T17:10:00.000Z'),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const session = buildSession({
      workDate: new Date('2026-12-11T00:00:00.000Z'),
      startTime: new Date('2026-12-11T10:00:00.000Z'),
      lunchTime: new Date('2026-12-11T15:00:00.000Z'),
      returnTime: new Date('2026-12-11T16:00:00.000Z'),
      endTime: null,
    });
    const snackRepo = buildSnackRepo([existingSnack], [], session);

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      sessionRepository: buildSessionRepo(session),
      snackBreakRepository: snackRepo,
      scheduleRepository: buildScheduleRepo(SnackBreakMode.TWO_PERIODS, 15),
      auditLogRepository: buildAuditRepo(),
    });

    const patchRes = await request(app).patch(`/api/snack-breaks/${SNACK_ID}`).send({
      startTime: '2026-12-11T11:00:00.000Z',
      endTime: '2026-12-11T11:15:00.000Z',
    });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.snackBreak.period).toBe(SnackPeriod.MORNING);
    expect(patchRes.body.generatedTimeOff).toBeNull();
  });

  it('should bound rounded delay TimeOffEntry endTime to period bounds when stopping near lunchTime', async () => {
    const activeSnack: SnackBreakEntry = {
      id: SNACK_ID,
      workSessionId: SESSION_ID,
      userId: USER_ID,
      period: SnackPeriod.MORNING,
      startTime: new Date('2026-12-10T12:00:00.000Z'),
      endTime: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const session = buildSession({
      startTime: new Date('2026-12-10T11:00:00.000Z'),
      lunchTime: new Date('2026-12-10T12:15:45.000Z'),
    });
    const snackRepo = buildSnackRepo([activeSnack], [], session);

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      sessionRepository: buildSessionRepo(session),
      snackBreakRepository: snackRepo,
      scheduleRepository: buildScheduleRepo(SnackBreakMode.TWO_PERIODS, 15),
      auditLogRepository: buildAuditRepo(),
    });

    const stopRes = await request(app)
      .post(`/api/sessions/2026-12-10/snack-breaks/${SNACK_ID}/stop`)
      .send({ stopTime: '2026-12-10T12:15:30.000Z' });

    expect(stopRes.status).toBe(200);
    expect(stopRes.body.generatedTimeOff).toMatchObject({
      startTime: '2026-12-10T12:15:00.000Z',
      endTime: '2026-12-10T12:15:45.000Z',
    });
  });

  it('should execute snack break mutation and AuditLog inside the same transaction context', async () => {
    const existingSnack: SnackBreakEntry = {
      id: SNACK_ID,
      workSessionId: SESSION_ID,
      userId: USER_ID,
      period: SnackPeriod.MORNING,
      startTime: new Date('2026-12-10T12:00:00.000Z'),
      endTime: new Date('2026-12-10T12:10:00.000Z'),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const session = buildSession({
      startTime: new Date('2026-12-10T11:00:00.000Z'),
      lunchTime: new Date('2026-12-10T15:00:00.000Z'),
    });
    const snackRepo = buildSnackRepo([existingSnack], [], session);
    const auditRepo = buildAuditRepo();
    const fakeTx = { __txBrand: 'mock-tx' } as unknown as Prisma.TransactionClient;
    const transactionManager: ITransactionManager = {
      run: jest.fn().mockImplementation(async op => op(fakeTx)),
    };

    const app = createApp({
      resolveTestUserId: async () => USER_ID,
      sessionRepository: buildSessionRepo(session),
      snackBreakRepository: snackRepo,
      scheduleRepository: buildScheduleRepo(SnackBreakMode.TWO_PERIODS, 15),
      auditLogRepository: auditRepo,
      transactionManager,
    });

    const patchRes = await request(app).patch(`/api/snack-breaks/${SNACK_ID}`).send({
      startTime: '2026-12-10T12:00:00.000Z',
      endTime: '2026-12-10T12:20:00.000Z',
      delayReason: 'Atraso no lanche',
    });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.generatedTimeOff.reason).toBe('Atraso no lanche');
    expect(transactionManager.run).toHaveBeenCalledTimes(1);
    expect(snackRepo.updateWithOptionalDelay).toHaveBeenCalledWith(
      SNACK_ID,
      USER_ID,
      expect.any(Object),
      expect.any(Object),
      fakeTx,
    );
    expect(auditRepo.create).toHaveBeenCalledWith(expect.any(Object), fakeTx);
  });
});
