import { type Prisma, SnackPeriod } from '@prisma/client';
import { prisma } from '../../shared/database/prisma';
import type { ChronologicalEvents } from '../../shared/utils/workTimeRules';
import type { WorkSessionWithTimeOffs } from './sessions.types';

const MAX_AUTO_END_BATCH = 90;

const SESSION_TIME_OFFS_INCLUDE = {
  timeOffs: {
    orderBy: { startTime: 'asc' },
  },
} as const;

const SESSION_RELATIONS_INCLUDE = {
  ...SESSION_TIME_OFFS_INCLUDE,
  snackBreaks: {
    orderBy: { startTime: 'asc' },
  },
} as const;

export interface SaveWorkSessionData extends ChronologicalEvents {
  notes: string | null;
  autoEnded?: boolean;
  autoEndConfirmedAt?: Date | null;
  lastActivityAt?: Date | null;
}

export interface IWorkSessionRepository {
  findByUserAndDate(
    userId: string,
    workDate: Date,
    tx?: Prisma.TransactionClient,
  ): Promise<WorkSessionWithTimeOffs | null>;
  findCompletedInRange(
    userId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<WorkSessionWithTimeOffs[]>;
  findAllInRange(
    userId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<WorkSessionWithTimeOffs[]>;
  upsertSession(
    userId: string,
    workDate: Date,
    data: SaveWorkSessionData,
    tx?: Prisma.TransactionClient,
  ): Promise<WorkSessionWithTimeOffs>;
  clearEvents(
    sessionId: string,
    userId: string,
    clearedEvents: ChronologicalEvents,
    clearTimeOffs: boolean,
    clearAfternoonSnack?: boolean,
    tx?: Prisma.TransactionClient,
  ): Promise<WorkSessionWithTimeOffs>;
  recordLastActivity(userId: string, workDate: Date, lastActivityAt: Date): Promise<void>;
  findIncompleteBeforeDate(
    userId: string,
    beforeWorkDate: Date,
  ): Promise<WorkSessionWithTimeOffs[]>;
  findPendingAutoEndConfirmations(userId: string): Promise<WorkSessionWithTimeOffs[]>;
  markAutoEnded(
    sessionId: string,
    userId: string,
    endTime: Date,
  ): Promise<boolean>;
  confirmAutoEnd(
    userId: string,
    workDate: Date,
    confirmedAt: Date,
  ): Promise<WorkSessionWithTimeOffs | null>;
}

export class WorkSessionRepository implements IWorkSessionRepository {
  async findByUserAndDate(
    userId: string,
    workDate: Date,
    tx?: Prisma.TransactionClient,
  ): Promise<WorkSessionWithTimeOffs | null> {
    return (tx ?? prisma).workSession.findUnique({
      where: { userId_workDate: { userId, workDate } },
      include: SESSION_RELATIONS_INCLUDE,
    });
  }

  async findCompletedInRange(
    userId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<WorkSessionWithTimeOffs[]> {
    return prisma.workSession.findMany({
      where: {
        userId,
        workDate: { gte: startDate, lte: endDate },
        startTime: { not: null },
        endTime: { not: null },
      },
      include: SESSION_TIME_OFFS_INCLUDE,
      orderBy: { workDate: 'asc' },
    });
  }

  async findAllInRange(
    userId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<WorkSessionWithTimeOffs[]> {
    return prisma.workSession.findMany({
      where: {
        userId,
        workDate: { gte: startDate, lte: endDate },
      },
      include: SESSION_TIME_OFFS_INCLUDE,
      orderBy: { workDate: 'asc' },
    });
  }

  async upsertSession(
    userId: string,
    workDate: Date,
    data: SaveWorkSessionData,
    tx?: Prisma.TransactionClient,
  ): Promise<WorkSessionWithTimeOffs> {
    const persistenceData: SaveWorkSessionData = {
      startTime: data.startTime,
      lunchTime: data.lunchTime,
      returnTime: data.returnTime,
      endTime: data.endTime,
      notes: data.notes,
    };

    if (data.autoEnded !== undefined) persistenceData.autoEnded = data.autoEnded;

    if (data.autoEndConfirmedAt !== undefined)
      persistenceData.autoEndConfirmedAt = data.autoEndConfirmedAt;

    if (data.lastActivityAt !== undefined) persistenceData.lastActivityAt = data.lastActivityAt;

    return (tx ?? prisma).workSession.upsert({
      where: { userId_workDate: { userId, workDate } },
      create: {
        userId,
        workDate,
        ...persistenceData,
      },
      update: persistenceData,
      include: SESSION_RELATIONS_INCLUDE,
    });
  }

  async clearEvents(
    sessionId: string,
    userId: string,
    clearedEvents: ChronologicalEvents,
    clearTimeOffs: boolean,
    clearAfternoonSnack?: boolean,
    tx?: Prisma.TransactionClient,
  ): Promise<WorkSessionWithTimeOffs> {
    const shouldClearAfternoonSnack = clearAfternoonSnack ?? clearedEvents.returnTime === null;

    const execute = async (client: Prisma.TransactionClient): Promise<WorkSessionWithTimeOffs> => {
      if (clearTimeOffs) {
        await client.timeOffEntry.deleteMany({
          where: { workSessionId: sessionId, userId },
        });
        await client.snackBreakEntry.deleteMany({
          where: { workSessionId: sessionId, userId },
        });
      } else if (shouldClearAfternoonSnack) {
        const afternoonSnacks = await client.snackBreakEntry.findMany({
          where: {
            workSessionId: sessionId,
            userId,
            period: SnackPeriod.AFTERNOON,
          },
          select: { id: true },
        });

        if (afternoonSnacks.length > 0) {
          const snackIds = afternoonSnacks.map(snack => snack.id);

          await client.timeOffEntry.deleteMany({
            where: {
              workSessionId: sessionId,
              userId,
              snackBreakEntryId: { in: snackIds },
            },
          });
          await client.snackBreakEntry.deleteMany({
            where: {
              id: { in: snackIds },
              userId,
            },
          });
        }
      }

      const autoEndResetData =
        clearedEvents.endTime === null
          ? { autoEnded: false, autoEndConfirmedAt: null, lastActivityAt: null }
          : {};

      return client.workSession.update({
        where: { id: sessionId, userId },
        data: {
          ...clearedEvents,
          ...autoEndResetData,
        },
        include: SESSION_RELATIONS_INCLUDE,
      });
    };

    return tx ? execute(tx) : prisma.$transaction(execute);
  }

  async recordLastActivity(userId: string, workDate: Date, lastActivityAt: Date): Promise<void> {
    await prisma.workSession.updateMany({
      where: {
        userId,
        workDate,
        startTime: { not: null },
        lunchTime: { not: null },
        returnTime: { not: null, lt: lastActivityAt },
        endTime: null,
      },
      data: { lastActivityAt },
    });
  }

  async findIncompleteBeforeDate(
    userId: string,
    beforeWorkDate: Date,
  ): Promise<WorkSessionWithTimeOffs[]> {
    return prisma.workSession.findMany({
      where: {
        userId,
        workDate: { lt: beforeWorkDate },
        startTime: { not: null },
        lunchTime: { not: null },
        returnTime: { not: null },
        endTime: null,
      },
      include: SESSION_RELATIONS_INCLUDE,
      orderBy: { workDate: 'asc' },
      take: MAX_AUTO_END_BATCH,
    });
  }

  async findPendingAutoEndConfirmations(userId: string): Promise<WorkSessionWithTimeOffs[]> {
    return prisma.workSession.findMany({
      where: {
        userId,
        autoEnded: true,
        autoEndConfirmedAt: null,
        endTime: { not: null },
      },
      include: SESSION_RELATIONS_INCLUDE,
      orderBy: { workDate: 'desc' },
      take: MAX_AUTO_END_BATCH,
    });
  }

  async markAutoEnded(
    sessionId: string,
    userId: string,
    endTime: Date,
  ): Promise<boolean> {
    const result = await prisma.workSession.updateMany({
      where: {
        id: sessionId,
        userId,
        endTime: null,
      },
      data: {
        endTime,
        autoEnded: true,
        autoEndConfirmedAt: null,
      },
    });

    return result.count > 0;
  }

  async confirmAutoEnd(
    userId: string,
    workDate: Date,
    confirmedAt: Date,
  ): Promise<WorkSessionWithTimeOffs | null> {
    const result = await prisma.workSession.updateMany({
      where: {
        userId,
        workDate,
        autoEnded: true,
        endTime: { not: null },
      },
      data: { autoEndConfirmedAt: confirmedAt },
    });

    if (result.count === 0) return null;

    return this.findByUserAndDate(userId, workDate);
  }
}
