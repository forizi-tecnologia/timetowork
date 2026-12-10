import { prisma } from '../../shared/database/prisma';
import type { ChronologicalEvents } from '../../shared/utils/workTimeRules';
import type { WorkSessionWithTimeOffs } from './sessions.types';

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
  ): Promise<WorkSessionWithTimeOffs>;
}

export class WorkSessionRepository implements IWorkSessionRepository {
  async findByUserAndDate(
    userId: string,
    workDate: Date,
  ): Promise<WorkSessionWithTimeOffs | null> {
    return prisma.workSession.findUnique({
      where: { userId_workDate: { userId, workDate } },
      include: {
        timeOffs: {
          orderBy: { startTime: 'asc' },
        },
      },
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
      include: {
        timeOffs: {
          orderBy: { startTime: 'asc' },
        },
      },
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
      include: {
        timeOffs: {
          orderBy: { startTime: 'asc' },
        },
      },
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
      include: {
        timeOffs: {
          orderBy: { startTime: 'asc' },
        },
      },
    });
  }

  async clearEvents(
    sessionId: string,
    userId: string,
    clearedEvents: ChronologicalEvents,
    clearTimeOffs: boolean,
  ): Promise<WorkSessionWithTimeOffs> {
    return prisma.$transaction(async tx => {
      if (clearTimeOffs) {
        await tx.timeOffEntry.deleteMany({
          where: { workSessionId: sessionId, userId },
        });
      }

      return tx.workSession.update({
        where: { id: sessionId, userId },
        data: clearedEvents,
        include: {
          timeOffs: {
            orderBy: { startTime: 'asc' },
          },
        },
      });
    });
  }
}
