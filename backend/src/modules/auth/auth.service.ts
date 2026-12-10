import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../../shared/config/env';
import type { IEmailSender } from '../../shared/email/email.types';
import {
  ConflictError,
  UnauthorizedError,
  ValidationError,
} from '../../shared/errors/AppError';
import { logger } from '../../shared/utils/logger';
import type { IAuthRepository } from './auth.repository';
import { toUserDto, type AuthResult, type UserDto } from './auth.types';
import {
  validateDeleteAccountInput,
  validateForgotPasswordInput,
  validateLoginInput,
  validateRegisterInput,
  validateResetPasswordInput,
  validateResetTokenInput,
  validateUpdatePasswordInput,
  validateUpdateProfileInput,
} from './auth.validation';

const BCRYPT_COST = 12;
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;
const DUMMY_PASSWORD_HASH = '$2b$12$zcTqEdCFokcgs.9iYRleSuYUNdq0g1IAJNS1tGCRU5nc.3PxBLEua';

export function hashOpaqueToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function preHashPassword(password: string): string {
  return crypto.createHash('sha256').update(password, 'utf8').digest('base64');
}

function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

function getSessionExpiryDate(): Date {
  const ttlMs = env.sessionTtlDays * 24 * 60 * 60 * 1000;
  return new Date(Date.now() + ttlMs);
}

function isUniqueConstraintError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;

  const code = 'code' in error ? error.code : undefined;
  return code === 'P2002';
}

export class AuthService {
  constructor(
    private readonly authRepository: IAuthRepository,
    private readonly emailSender: IEmailSender,
  ) {}

  async register(payload: unknown): Promise<AuthResult> {
    const input = validateRegisterInput(payload);
    const existing = await this.authRepository.findUserByEmail(input.email);

    if (existing)
      throw new ConflictError('An account with this email already exists.', 'AUTH_EMAIL_IN_USE');

    const passwordHash = await bcrypt.hash(preHashPassword(input.password), BCRYPT_COST);

    let user;

    try {
      user = await this.authRepository.createUserWithDefaultSchedule({
        name: input.name,
        email: input.email,
        passwordHash,
      });
    } catch (error) {
      if (isUniqueConstraintError(error))
        throw new ConflictError('An account with this email already exists.', 'AUTH_EMAIL_IN_USE');

      throw error;
    }

    const rawSessionToken = generateOpaqueToken();
    const expiresAt = getSessionExpiryDate();

    await this.authRepository.createSession({
      userId: user.id,
      tokenHash: hashOpaqueToken(rawSessionToken),
      expiresAt,
    });

    return {
      user: toUserDto(user),
      rawSessionToken,
      expiresAt,
    };
  }

  async login(payload: unknown): Promise<AuthResult> {
    const input = validateLoginInput(payload);
    const user = await this.authRepository.findUserByEmail(input.email);
    const passwordDigest = preHashPassword(input.password);

    if (!user) {
      await bcrypt.compare(passwordDigest, DUMMY_PASSWORD_HASH);
      throw new UnauthorizedError('Invalid email or password.', 'AUTH_INVALID_CREDENTIALS');
    }

    const passwordMatches = await bcrypt.compare(passwordDigest, user.passwordHash);

    if (!passwordMatches)
      throw new UnauthorizedError('Invalid email or password.', 'AUTH_INVALID_CREDENTIALS');

    const loggedInAt = new Date();

    await this.authRepository.updateLastLoginAt(user.id, loggedInAt);

    const rawSessionToken = generateOpaqueToken();
    const expiresAt = getSessionExpiryDate();

    await this.authRepository.createSession({
      userId: user.id,
      tokenHash: hashOpaqueToken(rawSessionToken),
      expiresAt,
    });

    return {
      user: toUserDto({ ...user, lastLoginAt: loggedInAt }),
      rawSessionToken,
      expiresAt,
    };
  }

  async logout(rawSessionToken: string | undefined): Promise<void> {
    if (!rawSessionToken || rawSessionToken.trim().length === 0) return;

    await this.authRepository.deleteSessionByTokenHash(hashOpaqueToken(rawSessionToken));
  }

  async getMe(userId: string): Promise<UserDto> {
    const user = await this.authRepository.findUserById(userId);

    if (!user)
      throw new UnauthorizedError('Authentication required.', 'UNAUTHORIZED');

    return toUserDto(user);
  }

  async forgotPassword(payload: unknown): Promise<void> {
    const input = validateForgotPasswordInput(payload);
    const user = await this.authRepository.findUserByEmail(input.email);

    if (!user) return;

    const rawToken = generateOpaqueToken();
    const tokenHash = hashOpaqueToken(rawToken);
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

    await this.authRepository.createPasswordResetTokenReplacingUnused({
      userId: user.id,
      tokenHash,
      expiresAt,
    });

    const baseUrl = env.appBaseUrl.replace(/\/+$/, '');
    const resetUrl = `${baseUrl}/reset-password?token=${rawToken}`;

    void this.emailSender
      .sendPasswordResetEmail({
        to: user.email,
        name: user.name,
        resetUrl,
        locale: input.locale,
      })
      .catch(async (error: unknown) => {
        logger.error('Failed to deliver password reset email.', {
          error: error instanceof Error ? error.message : 'Unknown email delivery error',
        });

        try {
          await this.authRepository.deleteResetTokenByHash(tokenHash);
        } catch (cleanupError) {
          logger.error('Failed to clean up reset token after email delivery failure.', {
            error: cleanupError instanceof Error ? cleanupError.message : 'Unknown cleanup error',
          });
        }
      });
  }

  async validateResetToken(rawToken: unknown): Promise<{ valid: true }> {
    const token = validateResetTokenInput(rawToken);
    const record = await this.authRepository.findResetTokenByHash(hashOpaqueToken(token));

    if (!record || record.usedAt !== null)
      throw new ValidationError('Reset token is invalid.', 'AUTH_RESET_TOKEN_INVALID');

    if (record.expiresAt.getTime() <= Date.now())
      throw new ValidationError('Reset token has expired.', 'AUTH_RESET_TOKEN_EXPIRED');

    return { valid: true };
  }

  async resetPassword(payload: unknown): Promise<AuthResult> {
    const input = validateResetPasswordInput(payload);
    const record = await this.authRepository.findResetTokenByHash(hashOpaqueToken(input.token));

    if (!record || record.usedAt !== null)
      throw new ValidationError('Reset token is invalid.', 'AUTH_RESET_TOKEN_INVALID');

    if (record.expiresAt.getTime() <= Date.now())
      throw new ValidationError('Reset token has expired.', 'AUTH_RESET_TOKEN_EXPIRED');

    const passwordHash = await bcrypt.hash(preHashPassword(input.password), BCRYPT_COST);
    const rawSessionToken = generateOpaqueToken();
    const expiresAt = getSessionExpiryDate();

    const updatedUser = await this.authRepository.completePasswordReset({
      userId: record.userId,
      tokenId: record.id,
      passwordHash,
      newSessionTokenHash: hashOpaqueToken(rawSessionToken),
      newSessionExpiresAt: expiresAt,
    });

    return {
      user: toUserDto(updatedUser),
      rawSessionToken,
      expiresAt,
    };
  }

  async updateProfile(userId: string, payload: unknown): Promise<UserDto> {
    const input = validateUpdateProfileInput(payload);
    const updatedUser = await this.authRepository.updateUserName(userId, input.name);

    if (!updatedUser)
      throw new UnauthorizedError('Authentication required.', 'UNAUTHORIZED');

    return toUserDto(updatedUser);
  }

  async updatePassword(userId: string, payload: unknown): Promise<AuthResult> {
    const input = validateUpdatePasswordInput(payload);
    const passwordHash = await bcrypt.hash(preHashPassword(input.password), BCRYPT_COST);
    const rawSessionToken = generateOpaqueToken();
    const expiresAt = getSessionExpiryDate();

    const updatedUser = await this.authRepository.updatePasswordAndRotateSession({
      userId,
      passwordHash,
      newSessionTokenHash: hashOpaqueToken(rawSessionToken),
      newSessionExpiresAt: expiresAt,
    });

    if (!updatedUser)
      throw new UnauthorizedError('Authentication required.', 'UNAUTHORIZED');

    return {
      user: toUserDto(updatedUser),
      rawSessionToken,
      expiresAt,
    };
  }

  async deleteAccount(userId: string, payload: unknown): Promise<void> {
    validateDeleteAccountInput(payload);
    const deleted = await this.authRepository.deleteUserById(userId);

    if (!deleted)
      throw new UnauthorizedError('Authentication required.', 'UNAUTHORIZED');
  }
}
