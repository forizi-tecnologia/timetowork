import type { PasswordResetToken, Session, User } from '@prisma/client';
import { prisma } from '../../shared/database/prisma';
import { ValidationError } from '../../shared/errors/AppError';
import type { ActiveSessionRecord } from './auth.types';

export interface CreateUserWithScheduleInput {
  name: string;
  email: string;
  passwordHash: string;
}

export interface CreateSessionInput {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

export interface CreatePasswordResetTokenInput {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

export interface CompletePasswordResetInput {
  userId: string;
  tokenId: string;
  passwordHash: string;
  newSessionTokenHash: string;
  newSessionExpiresAt: Date;
}

export interface UpdatePasswordAndRotateSessionInput {
  userId: string;
  passwordHash: string;
  newSessionTokenHash: string;
  newSessionExpiresAt: Date;
}

export interface IAuthRepository {
  findUserByEmail(email: string): Promise<User | null>;
  findUserById(userId: string): Promise<User | null>;
  createUserWithDefaultSchedule(input: CreateUserWithScheduleInput): Promise<User>;
  createSession(input: CreateSessionInput): Promise<Session>;
  findActiveSessionByTokenHash(tokenHash: string): Promise<ActiveSessionRecord | null>;
  deleteSessionByTokenHash(tokenHash: string): Promise<void>;
  invalidateUnusedResetTokensForUser(userId: string): Promise<void>;
  createPasswordResetToken(input: CreatePasswordResetTokenInput): Promise<PasswordResetToken>;
  createPasswordResetTokenReplacingUnused(
    input: CreatePasswordResetTokenInput,
  ): Promise<PasswordResetToken>;
  deleteResetTokenByHash(tokenHash: string): Promise<void>;
  findResetTokenByHash(tokenHash: string): Promise<PasswordResetToken | null>;
  completePasswordReset(input: CompletePasswordResetInput): Promise<User>;
  updateUserName(userId: string, name: string): Promise<User | null>;
  updateLastLoginAt(userId: string, loggedInAt: Date): Promise<void>;
  updatePasswordAndRotateSession(input: UpdatePasswordAndRotateSessionInput): Promise<User | null>;
  deleteUserById(userId: string): Promise<boolean>;
}

export class AuthRepository implements IAuthRepository {
  async findUserByEmail(email: string): Promise<User | null> {
    return prisma.user.findUnique({
      where: { email },
    });
  }

  async findUserById(userId: string): Promise<User | null> {
    return prisma.user.findUnique({
      where: { id: userId },
    });
  }

  async createUserWithDefaultSchedule(input: CreateUserWithScheduleInput): Promise<User> {
    return prisma.$transaction(async tx => {
      const user = await tx.user.create({
        data: {
          name: input.name,
          email: input.email,
          passwordHash: input.passwordHash,
          lastLoginAt: new Date(),
        },
      });

      await tx.workSchedule.create({
        data: { userId: user.id },
      });

      return user;
    });
  }

  async createSession(input: CreateSessionInput): Promise<Session> {
    return prisma.session.create({
      data: {
        userId: input.userId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
      },
    });
  }

  async findActiveSessionByTokenHash(tokenHash: string): Promise<ActiveSessionRecord | null> {
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!session) return null;

    if (session.expiresAt.getTime() <= Date.now()) return null;

    return {
      id: session.id,
      userId: session.userId,
      expiresAt: session.expiresAt,
      user: session.user,
    };
  }

  async deleteSessionByTokenHash(tokenHash: string): Promise<void> {
    await prisma.session.deleteMany({
      where: { tokenHash },
    });
  }

  async invalidateUnusedResetTokensForUser(userId: string): Promise<void> {
    await prisma.passwordResetToken.deleteMany({
      where: {
        userId,
        usedAt: null,
      },
    });
  }

  async createPasswordResetToken(
    input: CreatePasswordResetTokenInput,
  ): Promise<PasswordResetToken> {
    return prisma.passwordResetToken.create({
      data: {
        userId: input.userId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
      },
    });
  }

  async createPasswordResetTokenReplacingUnused(
    input: CreatePasswordResetTokenInput,
  ): Promise<PasswordResetToken> {
    return prisma.$transaction(async tx => {
      await tx.passwordResetToken.deleteMany({
        where: {
          userId: input.userId,
          usedAt: null,
        },
      });

      return tx.passwordResetToken.create({
        data: {
          userId: input.userId,
          tokenHash: input.tokenHash,
          expiresAt: input.expiresAt,
        },
      });
    });
  }

  async deleteResetTokenByHash(tokenHash: string): Promise<void> {
    await prisma.passwordResetToken.deleteMany({
      where: { tokenHash },
    });
  }

  async findResetTokenByHash(tokenHash: string): Promise<PasswordResetToken | null> {
    return prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });
  }

  async completePasswordReset(input: CompletePasswordResetInput): Promise<User> {
    return prisma.$transaction(async tx => {
      const now = new Date();
      const claimed = await tx.passwordResetToken.updateMany({
        where: {
          id: input.tokenId,
          usedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      });

      if (claimed.count !== 1)
        throw new ValidationError(
          'Reset token is invalid or has expired.',
          'AUTH_RESET_TOKEN_INVALID',
        );

      const updatedUser = await tx.user.update({
        where: { id: input.userId },
        data: { passwordHash: input.passwordHash },
      });

      await tx.passwordResetToken.deleteMany({
        where: {
          userId: input.userId,
          usedAt: null,
        },
      });

      await tx.session.deleteMany({
        where: { userId: input.userId },
      });

      await tx.session.create({
        data: {
          userId: input.userId,
          tokenHash: input.newSessionTokenHash,
          expiresAt: input.newSessionExpiresAt,
        },
      });

      return updatedUser;
    });
  }

  async updateUserName(userId: string, name: string): Promise<User | null> {
    try {
      return await prisma.user.update({
        where: { id: userId },
        data: { name },
      });
    } catch (error) {
      if (isRecordNotFoundError(error)) return null;

      throw error;
    }
  }

  async updateLastLoginAt(userId: string, loggedInAt: Date): Promise<void> {
    await prisma.user.update({
      where: { id: userId },
      data: { lastLoginAt: loggedInAt },
    });
  }

  async updatePasswordAndRotateSession(
    input: UpdatePasswordAndRotateSessionInput,
  ): Promise<User | null> {
    try {
      return await prisma.$transaction(async tx => {
        const updatedUser = await tx.user.update({
          where: { id: input.userId },
          data: { passwordHash: input.passwordHash },
        });

        await tx.session.deleteMany({
          where: { userId: input.userId },
        });

        await tx.session.create({
          data: {
            userId: input.userId,
            tokenHash: input.newSessionTokenHash,
            expiresAt: input.newSessionExpiresAt,
          },
        });

        return updatedUser;
      });
    } catch (error) {
      if (isRecordNotFoundError(error)) return null;

      throw error;
    }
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

function isRecordNotFoundError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;

  const code = 'code' in error ? error.code : undefined;
  return code === 'P2025';
}
