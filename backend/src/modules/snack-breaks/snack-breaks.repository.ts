import type {
  Prisma,
  SnackBreakEntry,
  SnackPeriod,
  TimeOffEntry,
  WorkSession,
} from '@prisma/client';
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
  findBySessionId(
    workSessionId: string,
    userId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<SnackBreakEntry[]>;
  findByIdForUser(
    id: string,
    userId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<SnackBreakWithRelations | null>;
  create(data: CreateSnackBreakData, tx?: Prisma.TransactionClient): Promise<SnackBreakEntry>;
  stopWithOptionalDelay(
    id: string,
    userId: string,
    endTime: Date,
    delayTimeOff: DelayTimeOffInput | null,
    tx?: Prisma.TransactionClient,
  ): Promise<SnackBreakMutationResult | null>;
  updateWithOptionalDelay(
    id: string,
    userId: string,
    data: UpdateSnackBreakData,
    delayTimeOff: DelayTimeOffInput | null,
    tx?: Prisma.TransactionClient,
  ): Promise<SnackBreakMutationResult | null>;
  deleteWithLinkedTimeOff(
    id: string,
    userId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<void>;
}

export class SnackBreakRepository implements ISnackBreakRepository {
  async findBySessionId(
    workSessionId: string,
    userId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<SnackBreakEntry[]> {
    return (tx ?? prisma).snackBreakEntry.findMany({
      where: { workSessionId, userId },
      orderBy: { startTime: 'asc' },
    });
  }

  async findByIdForUser(
    id: string,
    userId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<SnackBreakWithRelations | null> {
    return (tx ?? prisma).snackBreakEntry.findFirst({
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

  async create(
    data: CreateSnackBreakData,
    tx?: Prisma.TransactionClient,
  ): Promise<SnackBreakEntry> {
    return (tx ?? prisma).snackBreakEntry.create({ data });
  }

  async stopWithOptionalDelay(
    id: string,
    userId: string,
    endTime: Date,
    delayTimeOff: DelayTimeOffInput | null,
    tx?: Prisma.TransactionClient,
  ): Promise<SnackBreakMutationResult | null> {
    const execute = async (
      client: Prisma.TransactionClient,
    ): Promise<SnackBreakMutationResult | null> => {
      const updated = await client.snackBreakEntry.updateMany({
        where: { id, userId, endTime: null },
        data: { endTime },
      });

      if (updated.count === 0) return null;

      const snackBreak = await client.snackBreakEntry.findFirst({
        where: { id, userId },
      });

      if (!snackBreak) return null;

      if (!delayTimeOff)
        return { snackBreak, generatedTimeOff: null };

      const generatedTimeOff = await client.timeOffEntry.create({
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
    };

    return tx ? execute(tx) : prisma.$transaction(execute);
  }

  async updateWithOptionalDelay(
    id: string,
    userId: string,
    data: UpdateSnackBreakData,
    delayTimeOff: DelayTimeOffInput | null,
    tx?: Prisma.TransactionClient,
  ): Promise<SnackBreakMutationResult | null> {
    const execute = async (
      client: Prisma.TransactionClient,
    ): Promise<SnackBreakMutationResult | null> => {
      const updated = await client.snackBreakEntry.updateMany({
        where: { id, userId },
        data,
      });

      if (updated.count === 0) return null;

      const snackBreak = await client.snackBreakEntry.findFirst({
        where: { id, userId },
      });

      if (!snackBreak) return null;

      if (!delayTimeOff) {
        await client.timeOffEntry.deleteMany({
          where: { snackBreakEntryId: id, userId },
        });

        return { snackBreak, generatedTimeOff: null };
      }

      const existingDelay = await client.timeOffEntry.findFirst({
        where: { snackBreakEntryId: id, userId },
      });

      let generatedTimeOff: TimeOffEntry | null = null;

      if (existingDelay) {
        await client.timeOffEntry.updateMany({
          where: { id: existingDelay.id, userId },
          data: {
            startTime: delayTimeOff.startTime,
            endTime: delayTimeOff.endTime,
            reason: delayTimeOff.reason,
          },
        });
        generatedTimeOff = await client.timeOffEntry.findFirst({
          where: { id: existingDelay.id, userId },
        });
      } else {
        generatedTimeOff = await client.timeOffEntry.create({
          data: {
            workSessionId: delayTimeOff.workSessionId,
            userId,
            snackBreakEntryId: id,
            startTime: delayTimeOff.startTime,
            endTime: delayTimeOff.endTime,
            reason: delayTimeOff.reason,
          },
        });
      }

      return { snackBreak, generatedTimeOff };
    };

    return tx ? execute(tx) : prisma.$transaction(execute);
  }

  async deleteWithLinkedTimeOff(
    id: string,
    userId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const execute = async (client: Prisma.TransactionClient): Promise<void> => {
      await client.timeOffEntry.deleteMany({
        where: { snackBreakEntryId: id, userId },
      });
      await client.snackBreakEntry.deleteMany({
        where: { id, userId },
      });
    };

    if (tx) {
      await execute(tx);
      return;
    }

    await prisma.$transaction(execute);
  }
}
