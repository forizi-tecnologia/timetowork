import type { PasswordResetToken, Prisma, Session, UserExternalLogin } from '@prisma/client';
import { prisma } from '../../shared/database/prisma';
import { ValidationError } from '../../shared/errors/AppError';
import {
  GOOGLE_PROVIDER,
  type ActiveSessionRecord,
  type UserWithExternalLogins,
} from './auth.types';

export interface CreateUserWithScheduleInput {
  name: string;
  email: string;
  passwordHash: string;
  secondaryEmail?: string | null;
  hasPassword?: boolean;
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

export interface UpdateUserEmailsInput {
  userId: string;
  email: string;
  secondaryEmail: string | null;
}

export interface CreateExternalLoginInput {
  userId: string;
  provider: string;
  providerUserId: string;
  email: string;
  emailVerified: boolean;
  lastLoginAt?: Date;
}

export interface UpdateExternalLoginActivityInput {
  id: string;
  email: string;
  emailVerified: boolean;
  lastLoginAt?: Date;
}

export type ExternalLoginWithUser = UserExternalLogin & {
  user: UserWithExternalLogins;
};

export interface IAuthRepository {
  acquireEmailLocks(emails: string[], tx?: Prisma.TransactionClient): Promise<void>;
  findUserByEmail(email: string, tx?: Prisma.TransactionClient): Promise<UserWithExternalLogins | null>;
  findUserByLoginEmail(
    email: string,
    tx?: Prisma.TransactionClient,
  ): Promise<UserWithExternalLogins | null>;
  findAllUsersByAnyEmail(
    email: string,
    tx?: Prisma.TransactionClient,
  ): Promise<UserWithExternalLogins[]>;
  isEmailTaken(
    email: string,
    exceptUserId?: string,
    tx?: Prisma.TransactionClient,
  ): Promise<boolean>;
  findUserById(userId: string, tx?: Prisma.TransactionClient): Promise<UserWithExternalLogins | null>;
  createUserWithDefaultSchedule(
    input: CreateUserWithScheduleInput,
    tx?: Prisma.TransactionClient,
  ): Promise<UserWithExternalLogins>;
  createSession(input: CreateSessionInput, tx?: Prisma.TransactionClient): Promise<Session>;
  findActiveSessionByTokenHash(tokenHash: string): Promise<ActiveSessionRecord | null>;
  deleteSessionByTokenHash(tokenHash: string): Promise<void>;
  invalidateUnusedResetTokensForUser(userId: string): Promise<void>;
  createPasswordResetToken(input: CreatePasswordResetTokenInput): Promise<PasswordResetToken>;
  createPasswordResetTokenReplacingUnused(
    input: CreatePasswordResetTokenInput,
  ): Promise<PasswordResetToken>;
  deleteResetTokenByHash(tokenHash: string): Promise<void>;
  findResetTokenByHash(tokenHash: string): Promise<PasswordResetToken | null>;
  completePasswordReset(input: CompletePasswordResetInput): Promise<UserWithExternalLogins>;
  updateUserName(userId: string, name: string): Promise<UserWithExternalLogins | null>;
  updateLastLoginAt(userId: string, loggedInAt: Date, tx?: Prisma.TransactionClient): Promise<void>;
  updateUserEmails(
    input: UpdateUserEmailsInput,
    tx?: Prisma.TransactionClient,
  ): Promise<UserWithExternalLogins>;
  updatePasswordAndRotateSession(
    input: UpdatePasswordAndRotateSessionInput,
  ): Promise<UserWithExternalLogins | null>;
  deleteUserById(userId: string): Promise<boolean>;
  findExternalLoginBySubject(
    provider: string,
    providerUserId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<ExternalLoginWithUser | null>;
  createExternalLogin(
    input: CreateExternalLoginInput,
    tx?: Prisma.TransactionClient,
  ): Promise<UserExternalLogin>;
  updateExternalLoginActivity(
    input: UpdateExternalLoginActivityInput,
    tx?: Prisma.TransactionClient,
  ): Promise<UserExternalLogin>;
  deleteExternalLoginByUserAndProvider(
    userId: string,
    provider: string,
    tx?: Prisma.TransactionClient,
  ): Promise<boolean>;
}

const GOOGLE_LOGIN_INCLUDE = {
  externalLogins: {
    where: { provider: GOOGLE_PROVIDER },
  },
} as const;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export class AuthRepository implements IAuthRepository {
  async acquireEmailLocks(emails: string[], tx?: Prisma.TransactionClient): Promise<void> {
    if (!tx) return;

    const uniqueSortedEmails = Array.from(
      new Set(emails.map(normalizeEmail).filter(email => email.length > 0)),
    ).sort();

    for (const email of uniqueSortedEmails)
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${email}))`;
  }

  async findUserByEmail(
    email: string,
    tx?: Prisma.TransactionClient,
  ): Promise<UserWithExternalLogins | null> {
    const client = tx ?? prisma;

    return client.user.findUnique({
      where: { email: normalizeEmail(email) },
      include: GOOGLE_LOGIN_INCLUDE,
    });
  }

  async findUserByLoginEmail(
    email: string,
    tx?: Prisma.TransactionClient,
  ): Promise<UserWithExternalLogins | null> {
    const client = tx ?? prisma;
    const normalized = normalizeEmail(email);

    return client.user.findFirst({
      where: {
        OR: [{ email: normalized }, { secondaryEmail: normalized }],
      },
      include: GOOGLE_LOGIN_INCLUDE,
    });
  }

  async findAllUsersByAnyEmail(
    email: string,
    tx?: Prisma.TransactionClient,
  ): Promise<UserWithExternalLogins[]> {
    const client = tx ?? prisma;
    const normalized = normalizeEmail(email);

    return client.user.findMany({
      where: {
        OR: [{ email: normalized }, { secondaryEmail: normalized }],
      },
      include: GOOGLE_LOGIN_INCLUDE,
    });
  }

  async isEmailTaken(
    email: string,
    exceptUserId?: string,
    tx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const client = tx ?? prisma;
    const normalized = normalizeEmail(email);

    const existing = await client.user.findFirst({
      where: {
        ...(exceptUserId ? { id: { not: exceptUserId } } : {}),
        OR: [{ email: normalized }, { secondaryEmail: normalized }],
      },
      select: { id: true },
    });

    return Boolean(existing);
  }

  async findUserById(
    userId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<UserWithExternalLogins | null> {
    const client = tx ?? prisma;

    return client.user.findUnique({
      where: { id: userId },
      include: GOOGLE_LOGIN_INCLUDE,
    });
  }

  async createUserWithDefaultSchedule(
    input: CreateUserWithScheduleInput,
    tx?: Prisma.TransactionClient,
  ): Promise<UserWithExternalLogins> {
    const runCreate = async (client: Prisma.TransactionClient): Promise<UserWithExternalLogins> => {
      const user = await client.user.create({
        data: {
          name: input.name,
          email: normalizeEmail(input.email),
          secondaryEmail: input.secondaryEmail ? normalizeEmail(input.secondaryEmail) : null,
          passwordHash: input.passwordHash,
          hasPassword: input.hasPassword ?? true,
          lastLoginAt: new Date(),
        },
      });

      await client.workSchedule.create({
        data: { userId: user.id },
      });

      return { ...user, externalLogins: [] };
    };

    if (tx) return runCreate(tx);

    return prisma.$transaction(runCreate);
  }

  async createSession(
    input: CreateSessionInput,
    tx?: Prisma.TransactionClient,
  ): Promise<Session> {
    const client = tx ?? prisma;

    return client.session.create({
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

  async completePasswordReset(
    input: CompletePasswordResetInput,
  ): Promise<UserWithExternalLogins> {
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
        data: {
          passwordHash: input.passwordHash,
          hasPassword: true,
        },
        include: GOOGLE_LOGIN_INCLUDE,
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

  async updateUserName(userId: string, name: string): Promise<UserWithExternalLogins | null> {
    try {
      return await prisma.user.update({
        where: { id: userId },
        data: { name },
        include: GOOGLE_LOGIN_INCLUDE,
      });
    } catch (error) {
      if (isRecordNotFoundError(error)) return null;

      throw error;
    }
  }

  async updateLastLoginAt(
    userId: string,
    loggedInAt: Date,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const client = tx ?? prisma;

    await client.user.update({
      where: { id: userId },
      data: { lastLoginAt: loggedInAt },
    });
  }

  async updateUserEmails(
    input: UpdateUserEmailsInput,
    tx?: Prisma.TransactionClient,
  ): Promise<UserWithExternalLogins> {
    const client = tx ?? prisma;

    return client.user.update({
      where: { id: input.userId },
      data: {
        email: normalizeEmail(input.email),
        secondaryEmail: input.secondaryEmail ? normalizeEmail(input.secondaryEmail) : null,
      },
      include: GOOGLE_LOGIN_INCLUDE,
    });
  }

  async updatePasswordAndRotateSession(
    input: UpdatePasswordAndRotateSessionInput,
  ): Promise<UserWithExternalLogins | null> {
    try {
      return await prisma.$transaction(async tx => {
        const updatedUser = await tx.user.update({
          where: { id: input.userId },
          data: {
            passwordHash: input.passwordHash,
            hasPassword: true,
          },
          include: GOOGLE_LOGIN_INCLUDE,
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

  async findExternalLoginBySubject(
    provider: string,
    providerUserId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<ExternalLoginWithUser | null> {
    const client = tx ?? prisma;

    return client.userExternalLogin.findUnique({
      where: {
        provider_providerUserId: {
          provider,
          providerUserId,
        },
      },
      include: {
        user: {
          include: GOOGLE_LOGIN_INCLUDE,
        },
      },
    });
  }

  async createExternalLogin(
    input: CreateExternalLoginInput,
    tx?: Prisma.TransactionClient,
  ): Promise<UserExternalLogin> {
    const client = tx ?? prisma;

    return client.userExternalLogin.create({
      data: {
        userId: input.userId,
        provider: input.provider,
        providerUserId: input.providerUserId,
        email: normalizeEmail(input.email),
        emailVerified: input.emailVerified,
        ...(input.lastLoginAt !== undefined ? { lastLoginAt: input.lastLoginAt } : {}),
      },
    });
  }

  async updateExternalLoginActivity(
    input: UpdateExternalLoginActivityInput,
    tx?: Prisma.TransactionClient,
  ): Promise<UserExternalLogin> {
    const client = tx ?? prisma;

    return client.userExternalLogin.update({
      where: { id: input.id },
      data: {
        email: normalizeEmail(input.email),
        emailVerified: input.emailVerified,
        ...(input.lastLoginAt !== undefined ? { lastLoginAt: input.lastLoginAt } : {}),
      },
    });
  }

  async deleteExternalLoginByUserAndProvider(
    userId: string,
    provider: string,
    tx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const client = tx ?? prisma;
    const result = await client.userExternalLogin.deleteMany({
      where: { userId, provider },
    });

    return result.count > 0;
  }
}

function isRecordNotFoundError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;

  const code = 'code' in error ? error.code : undefined;
  return code === 'P2025';
}
