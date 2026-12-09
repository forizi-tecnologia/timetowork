import { prisma } from '../../shared/database/prisma';

export interface IHealthRepository {
  ping(): Promise<boolean>;
}

export class HealthRepository implements IHealthRepository {
  async ping(): Promise<boolean> {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
