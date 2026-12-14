import type { Prisma, TimeOffEntry, WorkSession } from '@prisma/client';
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
  create(data: CreateTimeOffData, tx?: Prisma.TransactionClient): Promise<TimeOffEntry>;
  findByIdForUser(
    id: string,
    userId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<TimeOffWithSession | null>;
  update(
    id: string,
    userId: string,
    data: UpdateTimeOffData,
    tx?: Prisma.TransactionClient,
  ): Promise<TimeOffEntry | null>;
  deleteById(id: string, userId: string, tx?: Prisma.TransactionClient): Promise<void>;
}

export class TimeOffRepository implements ITimeOffRepository {
  async create(data: CreateTimeOffData, tx?: Prisma.TransactionClient): Promise<TimeOffEntry> {
    return (tx ?? prisma).timeOffEntry.create({ data });
  }

  async findByIdForUser(
    id: string,
    userId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<TimeOffWithSession | null> {
    return (tx ?? prisma).timeOffEntry.findFirst({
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

  async update(
    id: string,
    userId: string,
    data: UpdateTimeOffData,
    tx?: Prisma.TransactionClient,
  ): Promise<TimeOffEntry | null> {
    const client = tx ?? prisma;
    const result = await client.timeOffEntry.updateMany({
      where: { id, userId },
      data,
    });

    if (result.count === 0) return null;

    return client.timeOffEntry.findFirst({
      where: { id, userId },
    });
  }

  async deleteById(id: string, userId: string, tx?: Prisma.TransactionClient): Promise<void> {
    await (tx ?? prisma).timeOffEntry.deleteMany({
      where: { id, userId },
    });
  }
}
