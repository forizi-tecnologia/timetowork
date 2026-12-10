import { prisma } from '../../shared/database/prisma';
import type { AdminUserRecord } from './admin.types';

export interface IAdminRepository {
  findAllUsers(): Promise<AdminUserRecord[]>;
  deleteUserById(userId: string): Promise<boolean>;
}

function isRecordNotFoundError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;

  const code = 'code' in error ? error.code : undefined;
  return code === 'P2025';
}

export class AdminRepository implements IAdminRepository {
  async findAllUsers(): Promise<AdminUserRecord[]> {
    return prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        rules: true,
        createdAt: true,
        lastLoginAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async deleteUserById(userId: string): Promise<boolean> {
    try {
      await prisma.user.delete({
        where: { id: userId },
      });
      return true;
    } catch (error) {
      if (isRecordNotFoundError(error)) return false;

      throw error;
    }
  }
}
