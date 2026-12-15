import crypto from 'node:crypto';
import { OAuth2Client, type TokenPayload } from 'google-auth-library';
import { env } from '../../shared/config/env';
import { ValidationError } from '../../shared/errors/AppError';

const VALID_GOOGLE_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);

export interface GoogleTokenPayload {
  subject: string;
  email: string;
  emailVerified: true;
  name: string | null;
}

export interface IGoogleIdTokenValidator {
  ensureConfigured(): void;
  validate(idToken: string, expectedNonce: string | undefined): Promise<GoogleTokenPayload>;
}

export type RawGoogleTokenPayload = Omit<Partial<TokenPayload>, 'aud'> & {
  aud?: string | string[];
};

const EMAIL_MAX_LENGTH = 254;
const EMAIL_CONTROL_CHAR_PATTERN = /[\r\n]/;

function hasMatchingAudience(aud: string | string[] | undefined, clientId: string): boolean {
  if (typeof aud === 'string') return aud === clientId;

  if (Array.isArray(aud)) return aud.includes(clientId);

  return false;
}

function isTimingSafeEqual(actual: string, expected: string): boolean {
  const actualBuf = Buffer.from(actual, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');

  if (actualBuf.length !== expectedBuf.length) return false;

  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function validateGoogleTokenPayload(
  payload: RawGoogleTokenPayload | undefined,
  clientId: string,
  expectedNonce: string | undefined,
): GoogleTokenPayload {
  const normalizedClientId = clientId.trim();

  if (normalizedClientId.length === 0)
    throw new ValidationError('Google sign-in is not configured.', 'AUTH_GOOGLE_NOT_CONFIGURED');

  if (typeof expectedNonce !== 'string' || expectedNonce.trim().length === 0)
    throw new ValidationError(
      'Google sign-in session has expired. Please try again.',
      'AUTH_GOOGLE_NONCE_EXPIRED',
    );

  if (!payload)
    throw new ValidationError('Invalid Google credential.', 'AUTH_GOOGLE_INVALID_CREDENTIAL');

  if (typeof payload.iss !== 'string' || !VALID_GOOGLE_ISSUERS.has(payload.iss))
    throw new ValidationError('Invalid Google credential.', 'AUTH_GOOGLE_INVALID_CREDENTIAL');

  if (!hasMatchingAudience(payload.aud, normalizedClientId))
    throw new ValidationError('Invalid Google credential.', 'AUTH_GOOGLE_INVALID_CREDENTIAL');

  if (
    Array.isArray(payload.aud) &&
    payload.aud.length > 1 &&
    (typeof payload.azp !== 'string' || payload.azp.length === 0)
  )
    throw new ValidationError('Invalid Google credential.', 'AUTH_GOOGLE_INVALID_CREDENTIAL');

  if (payload.azp !== undefined && payload.azp !== normalizedClientId)
    throw new ValidationError('Invalid Google credential.', 'AUTH_GOOGLE_INVALID_CREDENTIAL');

  if (payload.email_verified !== true)
    throw new ValidationError('Invalid Google credential.', 'AUTH_GOOGLE_INVALID_CREDENTIAL');

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';

  if (
    email.length === 0 ||
    email.length > EMAIL_MAX_LENGTH ||
    EMAIL_CONTROL_CHAR_PATTERN.test(email)
  )
    throw new ValidationError('Invalid Google credential.', 'AUTH_GOOGLE_INVALID_CREDENTIAL');

  const subject = typeof payload.sub === 'string' ? payload.sub.trim() : '';

  if (subject.length === 0)
    throw new ValidationError('Invalid Google credential.', 'AUTH_GOOGLE_INVALID_CREDENTIAL');

  if (
    typeof payload.nonce !== 'string' ||
    payload.nonce.length === 0 ||
    !isTimingSafeEqual(payload.nonce, expectedNonce)
  )
    throw new ValidationError('Invalid Google credential.', 'AUTH_GOOGLE_INVALID_CREDENTIAL');

  const name =
    typeof payload.name === 'string' && payload.name.trim().length > 0
      ? payload.name.trim()
      : null;

  return {
    subject,
    email,
    emailVerified: true,
    name,
  };
}

export class GoogleIdTokenValidator implements IGoogleIdTokenValidator {
  private readonly oauthClient: OAuth2Client;

  constructor(
    private readonly clientIdOverride?: string,
    oauthClientOverride?: OAuth2Client,
  ) {
    this.oauthClient = oauthClientOverride ?? new OAuth2Client();
  }

  private getClientId(): string {
    return (this.clientIdOverride ?? env.googleClientId).trim();
  }

  ensureConfigured(): void {
    if (this.getClientId().length === 0)
      throw new ValidationError('Google sign-in is not configured.', 'AUTH_GOOGLE_NOT_CONFIGURED');
  }

  async validate(idToken: string, expectedNonce: string | undefined): Promise<GoogleTokenPayload> {
    this.ensureConfigured();

    const clientId = this.getClientId();

    if (typeof idToken !== 'string' || idToken.trim().length === 0)
      throw new ValidationError('Google credential is required.', 'AUTH_GOOGLE_INVALID_CREDENTIAL');

    if (typeof expectedNonce !== 'string' || expectedNonce.trim().length === 0)
      throw new ValidationError(
        'Google sign-in session has expired. Please try again.',
        'AUTH_GOOGLE_NONCE_EXPIRED',
      );

    let payload: RawGoogleTokenPayload | undefined;

    try {
      const ticket = await this.oauthClient.verifyIdToken({
        idToken: idToken.trim(),
        audience: clientId,
      });
      payload = ticket.getPayload();
    } catch {
      throw new ValidationError('Invalid Google credential.', 'AUTH_GOOGLE_INVALID_CREDENTIAL');
    }

    return validateGoogleTokenPayload(payload, clientId, expectedNonce);
  }
}
