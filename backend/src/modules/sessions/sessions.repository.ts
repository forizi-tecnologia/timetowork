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
    return prisma.workSession.upsert({
      where: { userId_workDate: { userId, workDate } },
      create: {
        userId,
        workDate,
        ...data,
      },
      update: data,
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

      return tx.workSession.update({
        where: { id: sessionId, userId },
        data: clearedEvents,
        include: SESSION_RELATIONS_INCLUDE,
      });
    });
  }
}
