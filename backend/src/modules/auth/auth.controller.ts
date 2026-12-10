import type { CookieOptions, Request, Response } from 'express';
import { env } from '../../shared/config/env';
import { requireUserId, SESSION_COOKIE_NAME } from '../../shared/middleware/userContext';
import type { AuthService } from './auth.service';

function buildCookieBaseOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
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

export class AuthController {
  constructor(private readonly authService: AuthService) {}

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
    const rawToken =
      typeof req.cookies?.[SESSION_COOKIE_NAME] === 'string'
        ? req.cookies[SESSION_COOKIE_NAME]
        : undefined;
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
}
