import type { SnackBreakEntry, SnackPeriod, TimeOffEntry, WorkSession } from '@prisma/client';
import { prisma } from '../../shared/database/prisma';

export interface CreateSnackBreakData {
  workSessionId: string;
  userId: string;
  period: SnackPeriod;
  startTime: Date;
}

export interface DelayTimeOffInput {
  workSessionId: string;
  userId: string;
  startTime: Date;
  endTime: Date;
  reason: string;
}

export interface UpdateSnackBreakData {
  period?: SnackPeriod;
  startTime: Date;
  endTime: Date;
}

export interface SnackBreakMutationResult {
  snackBreak: SnackBreakEntry;
  generatedTimeOff: TimeOffEntry | null;
}

export type SnackBreakWithRelations = SnackBreakEntry & {
  workSession: WorkSession & { timeOffs: TimeOffEntry[] };
  timeOffEntry: TimeOffEntry | null;
};

export interface ISnackBreakRepository {
  findBySessionId(workSessionId: string, userId: string): Promise<SnackBreakEntry[]>;
  findByIdForUser(id: string, userId: string): Promise<SnackBreakWithRelations | null>;
  create(data: CreateSnackBreakData): Promise<SnackBreakEntry>;
  stopWithOptionalDelay(
    id: string,
    userId: string,
    endTime: Date,
    delayTimeOff: DelayTimeOffInput | null,
  ): Promise<SnackBreakMutationResult | null>;
  updateWithOptionalDelay(
    id: string,
    userId: string,
    data: UpdateSnackBreakData,
    delayTimeOff: DelayTimeOffInput | null,
  ): Promise<SnackBreakMutationResult | null>;
  deleteWithLinkedTimeOff(id: string, userId: string): Promise<void>;
}

export class SnackBreakRepository implements ISnackBreakRepository {
  async findBySessionId(workSessionId: string, userId: string): Promise<SnackBreakEntry[]> {
    return prisma.snackBreakEntry.findMany({
      where: { workSessionId, userId },
      orderBy: { startTime: 'asc' },
    });
  }

  async findByIdForUser(id: string, userId: string): Promise<SnackBreakWithRelations | null> {
    return prisma.snackBreakEntry.findFirst({
      where: { id, userId },
      include: {
        workSession: {
          include: {
            timeOffs: {
              orderBy: { startTime: 'asc' },
            },
          },
        },
        timeOffEntry: true,
      },
    });
  }

  async create(data: CreateSnackBreakData): Promise<SnackBreakEntry> {
    return prisma.snackBreakEntry.create({ data });
  }

  async stopWithOptionalDelay(
    id: string,
    userId: string,
    endTime: Date,
    delayTimeOff: DelayTimeOffInput | null,
  ): Promise<SnackBreakMutationResult | null> {
    return prisma.$transaction(async tx => {
      const updated = await tx.snackBreakEntry.updateMany({
        where: { id, userId, endTime: null },
        data: { endTime },
      });

      if (updated.count === 0) return null;

      const snackBreak = await tx.snackBreakEntry.findFirst({
        where: { id, userId },
      });

      if (!snackBreak) return null;

      if (!delayTimeOff)
        return { snackBreak, generatedTimeOff: null };

      const generatedTimeOff = await tx.timeOffEntry.create({
        data: {
          workSessionId: delayTimeOff.workSessionId,
          userId,
          snackBreakEntryId: id,
          startTime: delayTimeOff.startTime,
          endTime: delayTimeOff.endTime,
          reason: delayTimeOff.reason,
        },
      });

      return { snackBreak, generatedTimeOff };
    });
  }

  async updateWithOptionalDelay(
    id: string,
    userId: string,
    data: UpdateSnackBreakData,
    delayTimeOff: DelayTimeOffInput | null,
  ): Promise<SnackBreakMutationResult | null> {
    return prisma.$transaction(async tx => {
      const updated = await tx.snackBreakEntry.updateMany({
        where: { id, userId },
        data,
      });

      if (updated.count === 0) return null;

      const snackBreak = await tx.snackBreakEntry.findFirst({
        where: { id, userId },
      });

      if (!snackBreak) return null;

      if (!delayTimeOff) {
        await tx.timeOffEntry.deleteMany({
          where: { snackBreakEntryId: id, userId },
        });

        return { snackBreak, generatedTimeOff: null };
      }

      const existingDelay = await tx.timeOffEntry.findFirst({
        where: { snackBreakEntryId: id, userId },
      });

      const generatedTimeOff = existingDelay
        ? await tx.timeOffEntry.update({
            where: { id: existingDelay.id },
            data: {
              startTime: delayTimeOff.startTime,
              endTime: delayTimeOff.endTime,
              reason: delayTimeOff.reason,
            },
          })
        : await tx.timeOffEntry.create({
            data: {
              workSessionId: delayTimeOff.workSessionId,
              userId,
              snackBreakEntryId: id,
              startTime: delayTimeOff.startTime,
              endTime: delayTimeOff.endTime,
              reason: delayTimeOff.reason,
            },
          });

      return { snackBreak, generatedTimeOff };
    });
  }

  async deleteWithLinkedTimeOff(id: string, userId: string): Promise<void> {
    await prisma.$transaction(async tx => {
      await tx.timeOffEntry.deleteMany({
        where: { snackBreakEntryId: id, userId },
      });
      await tx.snackBreakEntry.deleteMany({
        where: { id, userId },
      });
    });
  }
}
