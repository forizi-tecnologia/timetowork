import type { TimeOffEntry } from '@prisma/client';
import { prisma } from '../../shared/database/prisma';

export interface CreateTimeOffData {
  workSessionId: string;
  userId: string;
  startTime: Date;
  endTime: Date;
  reason: string | null;
}

export interface ITimeOffRepository {
  create(data: CreateTimeOffData): Promise<TimeOffEntry>;
  findByIdForUser(id: string, userId: string): Promise<TimeOffEntry | null>;
  deleteById(id: string): Promise<void>;
}

export class TimeOffRepository implements ITimeOffRepository {
  async create(data: CreateTimeOffData): Promise<TimeOffEntry> {
    return prisma.timeOffEntry.create({ data });
  }

  async findByIdForUser(id: string, userId: string): Promise<TimeOffEntry | null> {
    return prisma.timeOffEntry.findFirst({
      where: { id, userId },
    });
  }

  async deleteById(id: string): Promise<void> {
    await prisma.timeOffEntry.delete({
      where: { id },
    });
  }
}
