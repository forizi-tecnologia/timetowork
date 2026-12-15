import type { CookieOptions, Request, Response } from 'express';
import { env } from '../../shared/config/env';
import { requireUserId, SESSION_COOKIE_NAME } from '../../shared/middleware/userContext';
import type { AuthService } from './auth.service';
import type { GoogleAuthService } from './googleAuth.service';

export const GOOGLE_NONCE_COOKIE_NAME = 'ttw_google_nonce';
const GOOGLE_NONCE_MAX_AGE_MS = 5 * 60 * 1000;

function buildCookieBaseOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    path: '/',
  };
}

function buildGoogleNonceCookieBaseOptions(): CookieOptions {
  const isProduction = env.nodeEnv === 'production';

  return {
    httpOnly: true,
    sameSite: isProduction ? 'strict' : 'lax',
    secure: isProduction,
    path: '/',
  };
}

function setSessionCookie(res: Response, rawToken: string, expiresAt: Date): void {
  const maxAge = Math.max(0, expiresAt.getTime() - Date.now());
  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    ...buildCookieBaseOptions(),
    maxAge,
  });
}

function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, buildCookieBaseOptions());
}

function setGoogleNonceCookie(res: Response, nonce: string): void {
  res.cookie(GOOGLE_NONCE_COOKIE_NAME, nonce, {
    ...buildGoogleNonceCookieBaseOptions(),
    maxAge: GOOGLE_NONCE_MAX_AGE_MS,
  });
}

function clearGoogleNonceCookie(res: Response): void {
  res.clearCookie(GOOGLE_NONCE_COOKIE_NAME, buildGoogleNonceCookieBaseOptions());
}

function readCookie(req: Request, name: string): string | undefined {
  const value = req.cookies?.[name];
  return typeof value === 'string' ? value : undefined;
}

export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly googleAuthService: GoogleAuthService,
  ) {}

  register = async (req: Request, res: Response): Promise<void> => {
    const result = await this.authService.register(req.body ?? {});
    setSessionCookie(res, result.rawSessionToken, result.expiresAt);
    res.status(201).json({ user: result.user });
  };

  login = async (req: Request, res: Response): Promise<void> => {
    const result = await this.authService.login(req.body ?? {});
    setSessionCookie(res, result.rawSessionToken, result.expiresAt);
    res.status(200).json({ user: result.user });
  };

  logout = async (req: Request, res: Response): Promise<void> => {
    const rawToken = readCookie(req, SESSION_COOKIE_NAME);
    await this.authService.logout(rawToken);
    clearSessionCookie(res);
    res.status(204).send();
  };

  me = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    const user = await this.authService.getMe(userId);
    res.status(200).json({ user });
  };

  forgotPassword = async (req: Request, res: Response): Promise<void> => {
    await this.authService.forgotPassword(req.body ?? {});
    res.status(200).json({ ok: true });
  };

  validateResetToken = async (req: Request, res: Response): Promise<void> => {
    const rawToken = typeof req.query.token === 'string' ? req.query.token : '';
    const result = await this.authService.validateResetToken(rawToken);
    res.status(200).json(result);
  };

  resetPassword = async (req: Request, res: Response): Promise<void> => {
    const result = await this.authService.resetPassword(req.body ?? {});
    setSessionCookie(res, result.rawSessionToken, result.expiresAt);
    res.status(200).json({ user: result.user });
  };

  updateProfile = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    const user = await this.authService.updateProfile(userId, req.body ?? {});
    res.status(200).json({ user });
  };

  updatePassword = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    const result = await this.authService.updatePassword(userId, req.body ?? {});
    setSessionCookie(res, result.rawSessionToken, result.expiresAt);
    res.status(200).json({ user: result.user });
  };

  deleteAccount = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    await this.authService.deleteAccount(userId, req.body ?? {});
    clearSessionCookie(res);
    res.status(204).send();
  };

  googleConfig = async (_req: Request, res: Response): Promise<void> => {
    const config = this.googleAuthService.getGoogleConfig();
    res.status(200).json(config);
  };

  googleNonce = async (_req: Request, res: Response): Promise<void> => {
    const result = this.googleAuthService.createGoogleNonce();
    setGoogleNonceCookie(res, result.nonce);
    res.status(200).json(result);
  };

  googleLogin = async (req: Request, res: Response): Promise<void> => {
    const expectedNonce = readCookie(req, GOOGLE_NONCE_COOKIE_NAME);
    let result;

    try {
      result = await this.googleAuthService.loginWithGoogle(req.body ?? {}, expectedNonce);
    } finally {
      clearGoogleNonceCookie(res);
    }

    setSessionCookie(res, result.rawSessionToken, result.expiresAt);
    res.status(200).json({ user: result.user });
  };

  googleLinkPreview = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    const expectedNonce = readCookie(req, GOOGLE_NONCE_COOKIE_NAME);
    const preview = await this.googleAuthService.previewGoogleLink(
      userId,
      req.body ?? {},
      expectedNonce,
    );
    res.status(200).json(preview);
  };

  googleLink = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    const expectedNonce = readCookie(req, GOOGLE_NONCE_COOKIE_NAME);
    let user;

    try {
      user = await this.googleAuthService.linkGoogleAccount(
        userId,
        req.body ?? {},
        expectedNonce,
      );
    } finally {
      clearGoogleNonceCookie(res);
    }

    res.status(200).json({ user });
  };

  googleUnlink = async (req: Request, res: Response): Promise<void> => {
    const userId = requireUserId(req);
    const user = await this.googleAuthService.unlinkGoogleAccount(userId, req.body ?? {});
    res.status(200).json({ user });
  };
}
