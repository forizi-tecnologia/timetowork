import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { env } from '../../shared/config/env';
import {
  type ITransactionManager,
  PrismaTransactionManager,
} from '../../shared/database/transaction';
import type { IEmailSender } from '../../shared/email/email.types';
import {
  AppError,
  ConflictError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../../shared/errors/AppError';
import { logger } from '../../shared/utils/logger';
import { AuditLogRepository, type IAuditLogRepository } from '../audit/audit.repository';
import {
  BCRYPT_COST,
  generateOpaqueToken,
  getSessionExpiryDate,
  hashOpaqueToken,
  isUniqueConstraintError,
  preHashPassword,
} from './auth.crypto';
import type { IAuthRepository } from './auth.repository';
import {
  GOOGLE_PROVIDER,
  resolveGoogleExternalLogin,
  toUserDto,
  type AuthResult,
  type GoogleConfigDto,
  type GoogleLinkPreviewDto,
  type GoogleNonceDto,
  type UserDto,
} from './auth.types';
import {
  NAME_MAX_LENGTH,
  NAME_MIN_LENGTH,
  validateGoogleLinkInput,
  validateGoogleLinkPreviewInput,
  validateGoogleLoginInput,
  validateGoogleUnlinkInput,
} from './auth.validation';
import type { GoogleTokenPayload, IGoogleIdTokenValidator } from './googleIdTokenValidator';

const FALLBACK_GOOGLE_NAME = 'Google User';

function buildGoogleName(payload: GoogleTokenPayload): string {
  const fromProfile = (payload.name ?? '').trim().slice(0, NAME_MAX_LENGTH).trim();

  if (fromProfile.length >= NAME_MIN_LENGTH) return fromProfile;

  const localPart = (payload.email.split('@')[0] ?? '').trim().slice(0, NAME_MAX_LENGTH).trim();

  if (localPart.length >= NAME_MIN_LENGTH) return localPart;

  return FALLBACK_GOOGLE_NAME;
}

export class GoogleAuthService {
  constructor(
    private readonly authRepository: IAuthRepository,
    private readonly googleIdTokenValidator: IGoogleIdTokenValidator,
    private readonly emailSender: IEmailSender,
    private readonly auditLogRepository: IAuditLogRepository = new AuditLogRepository(),
    private readonly transactionManager: ITransactionManager = new PrismaTransactionManager(),
    private readonly getClientId: () => string = () => env.googleClientId,
  ) {}

  getGoogleConfig(): GoogleConfigDto {
    const clientId = this.getClientId().trim();

    return {
      enabled: clientId.length > 0,
      clientId: clientId.length > 0 ? clientId : null,
    };
  }

  createGoogleNonce(): GoogleNonceDto {
    this.googleIdTokenValidator.ensureConfigured();

    return {
      nonce: crypto.randomBytes(32).toString('base64url'),
      clientId: this.getClientId().trim(),
    };
  }

  async loginWithGoogle(
    payload: unknown,
    expectedNonce: string | undefined,
  ): Promise<AuthResult> {
    const input = validateGoogleLoginInput(payload);

    let tokenPayload: GoogleTokenPayload;

    try {
      tokenPayload = await this.googleIdTokenValidator.validate(input.credential, expectedNonce);
    } catch (error) {
      if (error instanceof ValidationError && error.code === 'AUTH_GOOGLE_NOT_CONFIGURED')
        throw error;

      logger.warn('Google sign-in credential validation failed.', {
        reason: error instanceof AppError ? error.code : 'VERIFY_FAILED',
      });
      throw new UnauthorizedError('Unable to sign in with Google.', 'AUTH_GOOGLE_INVALID_CREDENTIAL');
    }

    const rawSessionToken = generateOpaqueToken();
    const expiresAt = getSessionExpiryDate();
    const sessionTokenHash = hashOpaqueToken(rawSessionToken);

    const preExistingLogin = await this.authRepository.findExternalLoginBySubject(
      GOOGLE_PROVIDER,
      tokenPayload.subject,
    );
    const preExistingUsers = preExistingLogin
      ? []
      : await this.authRepository.findAllUsersByAnyEmail(tokenPayload.email);
    const precomputedPasswordHash =
      !preExistingLogin && preExistingUsers.length === 0
        ? await bcrypt.hash(
            preHashPassword(crypto.randomBytes(32).toString('base64')),
            BCRYPT_COST,
          )
        : null;

    let userDto: UserDto;
    let autoLinkedNotice: { to: string; name: string; googleEmail: string } | null = null;

    try {
      userDto = await this.transactionManager.run(async tx => {
        await this.authRepository.acquireEmailLocks([tokenPayload.email], tx);

        const existingLogin = await this.authRepository.findExternalLoginBySubject(
          GOOGLE_PROVIDER,
          tokenPayload.subject,
          tx,
        );

        if (existingLogin) {
          return this.loginExistingGoogleSubject(
            existingLogin,
            tokenPayload,
            sessionTokenHash,
            expiresAt,
            tx,
          );
        }

        const matchingUsers = await this.authRepository.findAllUsersByAnyEmail(
          tokenPayload.email,
          tx,
        );

        if (matchingUsers.length > 1) {
          logger.error('Multiple accounts matched verified Google email during sign-in.', {
            matchCount: matchingUsers.length,
          });
          throw new UnauthorizedError(
            'Unable to sign in with Google.',
            'AUTH_GOOGLE_INVALID_CREDENTIAL',
          );
        }

        if (matchingUsers.length === 1) {
          const matchedUser = matchingUsers[0];

          if (resolveGoogleExternalLogin(matchedUser)) {
            logger.warn('Matched user already has a Google account linked.', {
              userId: matchedUser.id,
            });
            throw new UnauthorizedError(
              'Unable to sign in with Google.',
              'AUTH_GOOGLE_INVALID_CREDENTIAL',
            );
          }

          autoLinkedNotice = {
            to: matchedUser.email,
            name: matchedUser.name,
            googleEmail: tokenPayload.email,
          };

          return this.linkAndLoginExistingEmailUser(
            matchedUser,
            tokenPayload,
            sessionTokenHash,
            expiresAt,
            tx,
          );
        }

        return this.createGoogleOnlyUserAndLogin(
          tokenPayload,
          sessionTokenHash,
          expiresAt,
          precomputedPasswordHash,
          tx,
        );
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        logger.warn('Concurrent Google sign-in hit unique constraint.', {
          reason: 'UNIQUE_CONSTRAINT',
        });
        throw new UnauthorizedError(
          'Unable to sign in with Google.',
          'AUTH_GOOGLE_INVALID_CREDENTIAL',
        );
      }

      throw error;
    }

    if (autoLinkedNotice) {
      const notice = autoLinkedNotice as { to: string; name: string; googleEmail: string };

      void this.emailSender
        .sendGoogleLinkedEmail({
          to: notice.to,
          name: notice.name,
          googleEmail: notice.googleEmail,
          previousEmail: notice.to,
          emailChanged: false,
          locale: input.locale,
        })
        .catch((error: unknown) => {
          logger.error('Failed to deliver Google linked notice email.', {
            error: error instanceof Error ? error.message : 'Unknown email delivery error',
          });
        });
    }

    return {
      user: userDto,
      rawSessionToken,
      expiresAt,
    };
  }

  private async loginExistingGoogleSubject(
    existingLogin: NonNullable<Awaited<ReturnType<IAuthRepository['findExternalLoginBySubject']>>>,
    tokenPayload: GoogleTokenPayload,
    sessionTokenHash: string,
    expiresAt: Date,
    tx: Prisma.TransactionClient | undefined,
  ): Promise<UserDto> {
    const now = new Date();
    const previousGoogleEmail = existingLogin.email;
    let currentUser = existingLogin.user;

    const updatedLogin = await this.authRepository.updateExternalLoginActivity(
      {
        id: existingLogin.id,
        email: tokenPayload.email,
        emailVerified: true,
        lastLoginAt: now,
      },
      tx,
    );

    await this.authRepository.updateLastLoginAt(currentUser.id, now, tx);

    if (tokenPayload.email !== previousGoogleEmail && currentUser.email === previousGoogleEmail) {
      const emailTaken = await this.authRepository.isEmailTaken(
        tokenPayload.email,
        currentUser.id,
        tx,
      );

      if (emailTaken) {
        logger.warn('Skipping Google email promotion because target email is already taken.', {
          userId: currentUser.id,
        });
      } else {
        const nextSecondaryEmail =
          currentUser.email === tokenPayload.email
            ? currentUser.secondaryEmail
            : currentUser.email;

        await this.auditLogRepository.create(
          {
            userId: currentUser.id,
            entityType: 'User',
            entityId: currentUser.id,
            action: 'GOOGLE_EMAIL_PROMOTED',
            beforeData: {
              email: currentUser.email,
              secondaryEmail: currentUser.secondaryEmail,
            },
            afterData: {
              email: tokenPayload.email,
              secondaryEmail: nextSecondaryEmail,
            },
          },
          tx,
        );

        currentUser = await this.authRepository.updateUserEmails(
          {
            userId: currentUser.id,
            email: tokenPayload.email,
            secondaryEmail: nextSecondaryEmail,
          },
          tx,
        );
      }
    }

    await this.authRepository.createSession(
      {
        userId: currentUser.id,
        tokenHash: sessionTokenHash,
        expiresAt,
      },
      tx,
    );

    return toUserDto({ ...currentUser, lastLoginAt: now }, updatedLogin);
  }

  private async linkAndLoginExistingEmailUser(
    matchedUser: NonNullable<Awaited<ReturnType<IAuthRepository['findUserById']>>>,
    tokenPayload: GoogleTokenPayload,
    sessionTokenHash: string,
    expiresAt: Date,
    tx: Prisma.TransactionClient | undefined,
  ): Promise<UserDto> {
    const now = new Date();

    const createdLogin = await this.authRepository.createExternalLogin(
      {
        userId: matchedUser.id,
        provider: GOOGLE_PROVIDER,
        providerUserId: tokenPayload.subject,
        email: tokenPayload.email,
        emailVerified: true,
        lastLoginAt: now,
      },
      tx,
    );

    await this.authRepository.updateLastLoginAt(matchedUser.id, now, tx);

    await this.auditLogRepository.create(
      {
        userId: matchedUser.id,
        entityType: 'UserExternalLogin',
        entityId: createdLogin.id,
        action: 'GOOGLE_LINKED',
        afterData: {
          provider: GOOGLE_PROVIDER,
          email: tokenPayload.email,
        },
      },
      tx,
    );

    await this.authRepository.createSession(
      {
        userId: matchedUser.id,
        tokenHash: sessionTokenHash,
        expiresAt,
      },
      tx,
    );

    return toUserDto({ ...matchedUser, lastLoginAt: now }, createdLogin);
  }

  private async createGoogleOnlyUserAndLogin(
    tokenPayload: GoogleTokenPayload,
    sessionTokenHash: string,
    expiresAt: Date,
    precomputedPasswordHash: string | null,
    tx: Prisma.TransactionClient | undefined,
  ): Promise<UserDto> {
    const now = new Date();
    const passwordHash =
      precomputedPasswordHash ??
      (await bcrypt.hash(
        preHashPassword(crypto.randomBytes(32).toString('base64')),
        BCRYPT_COST,
      ));

    const createdUser = await this.authRepository.createUserWithDefaultSchedule(
      {
        name: buildGoogleName(tokenPayload),
        email: tokenPayload.email,
        passwordHash,
        secondaryEmail: null,
        hasPassword: false,
      },
      tx,
    );

    const createdLogin = await this.authRepository.createExternalLogin(
      {
        userId: createdUser.id,
        provider: GOOGLE_PROVIDER,
        providerUserId: tokenPayload.subject,
        email: tokenPayload.email,
        emailVerified: true,
        lastLoginAt: now,
      },
      tx,
    );

    await this.auditLogRepository.create(
      {
        userId: createdUser.id,
        entityType: 'User',
        entityId: createdUser.id,
        action: 'GOOGLE_ACCOUNT_CREATED',
        afterData: {
          email: createdUser.email,
          hasPassword: false,
        },
      },
      tx,
    );

    await this.authRepository.createSession(
      {
        userId: createdUser.id,
        tokenHash: sessionTokenHash,
        expiresAt,
      },
      tx,
    );

    return toUserDto(createdUser, createdLogin);
  }

  async previewGoogleLink(
    userId: string,
    payload: unknown,
    expectedNonce: string | undefined,
  ): Promise<GoogleLinkPreviewDto> {
    const input = validateGoogleLinkPreviewInput(payload);
    const tokenPayload = await this.googleIdTokenValidator.validate(
      input.credential,
      expectedNonce,
    );

    const user = await this.authRepository.findUserById(userId);

    if (!user)
      throw new UnauthorizedError('Authentication required.', 'UNAUTHORIZED');

    const existingBySub = await this.authRepository.findExternalLoginBySubject(
      GOOGLE_PROVIDER,
      tokenPayload.subject,
    );

    if (existingBySub) {
      if (existingBySub.userId !== user.id)
        throw new ConflictError(
          'This Google account is already linked to another user.',
          'AUTH_GOOGLE_SUB_IN_USE',
        );

      return {
        googleEmail: tokenPayload.email,
        emailWillChange: false,
        currentEmail: user.email,
      };
    }

    if (resolveGoogleExternalLogin(user))
      throw new ConflictError(
        'A Google account is already linked to your account.',
        'AUTH_GOOGLE_ALREADY_LINKED',
      );

    const emailTaken = await this.authRepository.isEmailTaken(tokenPayload.email, user.id);

    if (emailTaken)
      throw new ConflictError(
        'This email is already in use by another account.',
        'AUTH_GOOGLE_EMAIL_IN_USE',
      );

    return {
      googleEmail: tokenPayload.email,
      emailWillChange: tokenPayload.email !== user.email,
      currentEmail: user.email,
    };
  }

  async linkGoogleAccount(
    userId: string,
    payload: unknown,
    expectedNonce: string | undefined,
  ): Promise<UserDto> {
    const input = validateGoogleLinkInput(payload);
    const tokenPayload = await this.googleIdTokenValidator.validate(
      input.credential,
      expectedNonce,
    );

    let noticeDetails: {
      previousEmail: string;
      name: string;
      emailChanged: boolean;
    } | null = null;

    let userDto: UserDto;

    try {
      userDto = await this.transactionManager.run(async tx => {
        const initialUser = await this.authRepository.findUserById(userId, tx);

        if (!initialUser)
          throw new UnauthorizedError('Authentication required.', 'UNAUTHORIZED');

        const lockEmails = [
          initialUser.email,
          initialUser.secondaryEmail,
          tokenPayload.email,
        ].filter((value): value is string => typeof value === 'string' && value.length > 0);

        await this.authRepository.acquireEmailLocks(lockEmails, tx);

        const currentUser = await this.authRepository.findUserById(userId, tx);

        if (!currentUser)
          throw new UnauthorizedError('Authentication required.', 'UNAUTHORIZED');

      const existingBySub = await this.authRepository.findExternalLoginBySubject(
        GOOGLE_PROVIDER,
        tokenPayload.subject,
        tx,
      );

      if (existingBySub) {
        if (existingBySub.userId !== currentUser.id)
          throw new ConflictError(
            'This Google account is already linked to another user.',
            'AUTH_GOOGLE_SUB_IN_USE',
          );

        const refreshedLogin = await this.authRepository.updateExternalLoginActivity(
          {
            id: existingBySub.id,
            email: tokenPayload.email,
            emailVerified: true,
          },
          tx,
        );

        return toUserDto(currentUser, refreshedLogin);
      }

      if (resolveGoogleExternalLogin(currentUser))
        throw new ConflictError(
          'A Google account is already linked to your account.',
          'AUTH_GOOGLE_ALREADY_LINKED',
        );

      const emailTaken = await this.authRepository.isEmailTaken(
        tokenPayload.email,
        currentUser.id,
        tx,
      );

      if (emailTaken)
        throw new ConflictError(
          'This email is already in use by another account.',
          'AUTH_GOOGLE_EMAIL_IN_USE',
        );

      const previousEmail = currentUser.email;
      const emailChanged = tokenPayload.email !== previousEmail;
      let updatedUser = currentUser;

      if (emailChanged) {
        updatedUser = await this.authRepository.updateUserEmails(
          {
            userId: currentUser.id,
            email: tokenPayload.email,
            secondaryEmail: previousEmail,
          },
          tx,
        );
      }

      const createdLogin = await this.authRepository.createExternalLogin(
        {
          userId: currentUser.id,
          provider: GOOGLE_PROVIDER,
          providerUserId: tokenPayload.subject,
          email: tokenPayload.email,
          emailVerified: true,
        },
        tx,
      );

      await this.auditLogRepository.create(
        {
          userId: currentUser.id,
          entityType: 'UserExternalLogin',
          entityId: createdLogin.id,
          action: 'GOOGLE_LINKED',
          afterData: {
            provider: GOOGLE_PROVIDER,
            email: tokenPayload.email,
          },
        },
        tx,
      );

      if (emailChanged) {
        await this.auditLogRepository.create(
          {
            userId: currentUser.id,
            entityType: 'User',
            entityId: currentUser.id,
            action: 'GOOGLE_EMAIL_PROMOTED',
            beforeData: {
              email: previousEmail,
              secondaryEmail: currentUser.secondaryEmail,
            },
            afterData: {
              email: updatedUser.email,
              secondaryEmail: updatedUser.secondaryEmail,
            },
          },
          tx,
        );
      }

      noticeDetails = {
        previousEmail,
        name: updatedUser.name,
        emailChanged,
      };

      return toUserDto(updatedUser, createdLogin);
      });
    } catch (error) {
      if (isUniqueConstraintError(error))
        throw new ConflictError(
          'This Google account or email is already linked to another user.',
          'AUTH_GOOGLE_SUB_IN_USE',
        );

      throw error;
    }

    if (noticeDetails) {
      const details = noticeDetails as {
        previousEmail: string;
        name: string;
        emailChanged: boolean;
      };

      void this.emailSender
        .sendGoogleLinkedEmail({
          to: details.previousEmail,
          name: details.name,
          googleEmail: tokenPayload.email,
          previousEmail: details.previousEmail,
          emailChanged: details.emailChanged,
          locale: input.locale,
        })
        .catch((error: unknown) => {
          logger.error('Failed to deliver Google linked notice email.', {
            error: error instanceof Error ? error.message : 'Unknown email delivery error',
          });
        });
    }

    return userDto;
  }

  async unlinkGoogleAccount(userId: string, payload: unknown): Promise<UserDto> {
    const input = validateGoogleUnlinkInput(payload);

    const unlinkedUser = await this.transactionManager.run(async tx => {
      const currentUser = await this.authRepository.findUserById(userId, tx);

      if (!currentUser)
        throw new UnauthorizedError('Authentication required.', 'UNAUTHORIZED');

      const existingGoogle = resolveGoogleExternalLogin(currentUser);

      if (!existingGoogle)
        throw new NotFoundError('Google account is not connected.', 'AUTH_GOOGLE_NOT_LINKED');

      if (!currentUser.hasPassword)
        throw new ValidationError(
          'Set a password before disconnecting Google.',
          'AUTH_GOOGLE_PASSWORD_REQUIRED',
        );

      await this.authRepository.deleteExternalLoginByUserAndProvider(
        currentUser.id,
        GOOGLE_PROVIDER,
        tx,
      );

      await this.auditLogRepository.create(
        {
          userId: currentUser.id,
          entityType: 'UserExternalLogin',
          entityId: existingGoogle.id,
          action: 'GOOGLE_UNLINKED',
          beforeData: {
            provider: GOOGLE_PROVIDER,
            email: existingGoogle.email,
          },
        },
        tx,
      );

      return currentUser;
    });

    void this.emailSender
      .sendGoogleUnlinkedEmail({
        to: unlinkedUser.email,
        name: unlinkedUser.name,
        locale: input.locale,
      })
      .catch((error: unknown) => {
        logger.error('Failed to deliver Google unlinked notice email.', {
          error: error instanceof Error ? error.message : 'Unknown email delivery error',
        });
      });

    return toUserDto(unlinkedUser, null);
  }
}
