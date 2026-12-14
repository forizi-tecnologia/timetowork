import { SnackPeriod } from '@prisma/client';
import { prisma } from '../../shared/database/prisma';
import type { ChronologicalEvents } from '../../shared/utils/workTimeRules';
import type { WorkSessionWithTimeOffs } from './sessions.types';

const SESSION_RELATIONS_INCLUDE = {
  timeOffs: {
    orderBy: { startTime: 'asc' },
  },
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
  findByUserAndDate(userId: string, workDate: Date): Promise<WorkSessionWithTimeOffs | null>;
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
  ): Promise<WorkSessionWithTimeOffs>;
  clearEvents(
    sessionId: string,
    userId: string,
    clearedEvents: ChronologicalEvents,
    clearTimeOffs: boolean,
    clearAfternoonSnack?: boolean,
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
  ): Promise<WorkSessionWithTimeOffs | null>;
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
  ): Promise<WorkSessionWithTimeOffs | null> {
    return prisma.workSession.findUnique({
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
      include: SESSION_RELATIONS_INCLUDE,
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
      include: SESSION_RELATIONS_INCLUDE,
      orderBy: { workDate: 'asc' },
    });
  }

  async upsertSession(
    userId: string,
    workDate: Date,
    data: SaveWorkSessionData,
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

    return prisma.workSession.upsert({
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
  ): Promise<WorkSessionWithTimeOffs> {
    const shouldClearAfternoonSnack = clearAfternoonSnack ?? clearedEvents.returnTime === null;

    return prisma.$transaction(async tx => {
      if (clearTimeOffs) {
        await tx.timeOffEntry.deleteMany({
          where: { workSessionId: sessionId, userId },
        });
        await tx.snackBreakEntry.deleteMany({
          where: { workSessionId: sessionId, userId },
        });
      } else if (shouldClearAfternoonSnack) {
        const afternoonSnacks = await tx.snackBreakEntry.findMany({
          where: {
            workSessionId: sessionId,
            userId,
            period: SnackPeriod.AFTERNOON,
          },
          select: { id: true },
        });

        if (afternoonSnacks.length > 0) {
          const snackIds = afternoonSnacks.map(snack => snack.id);

          await tx.timeOffEntry.deleteMany({
            where: {
              workSessionId: sessionId,
              userId,
              snackBreakEntryId: { in: snackIds },
            },
          });
          await tx.snackBreakEntry.deleteMany({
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

      return tx.workSession.update({
        where: { id: sessionId, userId },
        data: {
          ...clearedEvents,
          ...autoEndResetData,
        },
        include: SESSION_RELATIONS_INCLUDE,
      });
    });
  }

  async recordLastActivity(userId: string, workDate: Date, lastActivityAt: Date): Promise<void> {
    await prisma.workSession.updateMany({
      where: {
        userId,
        workDate,
        startTime: { not: null },
        lunchTime: { not: null },
        returnTime: { not: null },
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
    });
  }

  async markAutoEnded(
    sessionId: string,
    userId: string,
    endTime: Date,
  ): Promise<WorkSessionWithTimeOffs | null> {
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

    if (result.count === 0) return null;

    return prisma.workSession.findFirst({
      where: { id: sessionId, userId },
      include: SESSION_RELATIONS_INCLUDE,
    });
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
