import type { Prisma } from '@prisma/client';
import { prisma } from './prisma';

export interface ITransactionManager {
  run<T>(operation: (tx?: Prisma.TransactionClient) => Promise<T>): Promise<T>;
}

export class PrismaTransactionManager implements ITransactionManager {
  async run<T>(operation: (tx?: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return prisma.$transaction(tx => operation(tx));
  }
}

export class PassthroughTransactionManager implements ITransactionManager {
  async run<T>(operation: (tx?: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return operation(undefined);
  }
}
