import type { WorkSchedule } from '@prisma/client';
import { prisma } from '../../shared/database/prisma';
import type { UpdateWorkScheduleRequest } from './schedules.types';

export interface IWorkScheduleRepository {
  findByUserId(userId: string): Promise<WorkSchedule | null>;
  createDefault(userId: string): Promise<WorkSchedule>;
  upsert(userId: string, data: UpdateWorkScheduleRequest): Promise<WorkSchedule>;
}

export class WorkScheduleRepository implements IWorkScheduleRepository {
  async findByUserId(userId: string): Promise<WorkSchedule | null> {
    return prisma.workSchedule.findUnique({
      where: { userId },
    });
  }

  async createDefault(userId: string): Promise<WorkSchedule> {
    return prisma.workSchedule.create({
      data: { userId },
    });
  }

  async upsert(userId: string, data: UpdateWorkScheduleRequest): Promise<WorkSchedule> {
    return prisma.workSchedule.upsert({
      where: { userId },
      create: {
        userId,
        ...data,
      },
      update: data,
    });
  }
}
