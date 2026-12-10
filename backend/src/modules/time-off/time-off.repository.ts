import type { TimeOffEntry, WorkSession } from '@prisma/client';
import { prisma } from '../../shared/database/prisma';

export interface CreateTimeOffData {
  workSessionId: string;
  userId: string;
  startTime: Date;
  endTime: Date;
  reason: string | null;
}

export interface UpdateTimeOffData {
  startTime: Date;
  endTime: Date;
  reason: string | null;
}

export type TimeOffWithSession = TimeOffEntry & {
  workSession: WorkSession & { timeOffs: TimeOffEntry[] };
};

export interface ITimeOffRepository {
  create(data: CreateTimeOffData): Promise<TimeOffEntry>;
  findByIdForUser(id: string, userId: string): Promise<TimeOffWithSession | null>;
  update(id: string, data: UpdateTimeOffData): Promise<TimeOffEntry>;
  deleteById(id: string): Promise<void>;
}

export class TimeOffRepository implements ITimeOffRepository {
  async create(data: CreateTimeOffData): Promise<TimeOffEntry> {
    return prisma.timeOffEntry.create({ data });
  }

  async findByIdForUser(id: string, userId: string): Promise<TimeOffWithSession | null> {
    return prisma.timeOffEntry.findFirst({
      where: { id, userId },
      include: {
        workSession: {
          include: {
            timeOffs: {
              orderBy: { startTime: 'asc' },
            },
          },
        },
      },
    });
  }

  async update(id: string, data: UpdateTimeOffData): Promise<TimeOffEntry> {
    return prisma.timeOffEntry.update({
      where: { id },
      data,
    });
  }

  async deleteById(id: string): Promise<void> {
    await prisma.timeOffEntry.delete({
      where: { id },
    });
  }
}
