# flow-auth-and-users

Authentication, password recovery, session management, email delivery, and multi-user isolation architecture.

## Design Goals

- Email + password authentication with strict `userId` isolation across all user-owned entities (`WorkSchedule`, `WorkSession`, `TimeOffEntry`, `Session`, `PasswordResetToken`).
- No default-user fallback on protected API routes (`401 UNAUTHORIZED` when unauthenticated or expired).

## Implemented Backend Endpoints (`backend/src/modules/auth/`)

- `POST /api/auth/register`: Validates `name` (2–100 chars), `email` (trimmed, lowercased, max 254 chars), strong `password` (8–128 chars, letter + digit + special char), `confirmPassword`, and `acceptedTerms: true`; creates `User` + default `WorkSchedule` atomically in a Prisma transaction; issues `ttw_session` cookie; returns `201 { user }`. Duplicate email throws `409 AUTH_EMAIL_IN_USE`.
- `POST /api/auth/login`: Verifies credentials with `bcryptjs` (cost 12) and constant-time dummy comparison when user does not exist; returns `401 AUTH_INVALID_CREDENTIALS` on mismatch; creates `Session` and sets `ttw_session` cookie; returns `200 { user }`.
- `POST /api/auth/logout`: Deletes `Session` matching hashed cookie token and clears `ttw_session` cookie (`204`).
- `GET /api/auth/me`: Protected by `requireAuth`; returns `200 { user }` (`UserDto` never includes `passwordHash`).
- `PATCH /api/auth/profile`: Protected by `requireAuth` (rate limit `120`/15m); validates `name` (2–100 chars, `AUTH_NAME_INVALID`), updates `User.name`, and returns `200 { user }`.
- `PATCH /api/auth/password`: Protected by `requireAuth` (rate limit `20`/15m); validates strong `password` + `confirmPassword`, hashes with SHA-256 + `bcryptjs`, atomically updates `User.passwordHash`, revokes prior sessions, issues a new session + `ttw_session` cookie, and returns `200 { user }`.
- `DELETE /api/auth/account`: Protected by `requireAuth` (rate limit `10`/15m); validates `confirmation` (`'confirmo'` or `'confirm'`, `AUTH_DELETE_CONFIRMATION_INVALID`), deletes `User` (cascading all user-owned records), clears `ttw_session` cookie, and returns `204`.
- `POST /api/auth/forgot-password`: Validates `email` and optional `locale` (`'pt-BR' | 'en-US'`); always returns `200 { ok: true }` to prevent account enumeration. For existing users, transactionally replaces prior unused reset tokens (`createPasswordResetTokenReplacingUnused`) with a 32-byte SHA-256 hashed token with 30-minute expiry (`PasswordResetToken`), and dispatches a localized reset email asynchronously via `IEmailSender` (`SmtpEmailSender`), cleaning up the token if delivery fails.
- `GET /api/auth/reset-password/validate?token=...`: Checks token format (`<= 128` chars), existence, `!usedAt`, and `expiresAt > now` (`200 { valid: true }` or `400 AUTH_RESET_TOKEN_INVALID` / `AUTH_RESET_TOKEN_EXPIRED`).
- `POST /api/auth/reset-password`: Validates token and strong password + `confirmPassword`; atomically claims the unused, non-expired token (`updateMany` where `usedAt: null, expiresAt > now`), updates `User.passwordHash`, deletes remaining unused reset tokens for the user, revokes all prior `Session` rows, creates a new `Session` and sets `ttw_session` cookie, returning `200 { user }`.

## Security & Infrastructure Requirements

1. **Password Hashing**: Pre-hashes passwords with SHA-256 (base64) before `bcryptjs` with cost `12` (`BCRYPT_COST = 12`) to avoid bcrypt's 72-byte truncation limit. Never store or log plaintext passwords or tokens. Never expose `passwordHash` in `UserDto` (`toUserDto`).
2. **Session Management**:
   - Cryptographically random 32-byte opaque session token (`crypto.randomBytes(32).toString('hex')`) stored in `ttw_session` cookie (`HttpOnly`, `SameSite=Lax`, `Secure` in production, `Path=/`, `maxAge` matching `SESSION_TTL_DAYS`).
   - Only SHA-256 hex digest (`Session.tokenHash`) is stored in PostgreSQL.
3. **Protected Routes, Caching & Rate Limiting**:
   - `createRequireAuthMiddleware` (`backend/src/shared/middleware/userContext.ts`) validates `ttw_session`, verifies `expiresAt > now`, attaches `req.userId`, and rejects unauthenticated requests with `401 UNAUTHORIZED`. Test override `resolveTestUserId` is only honored when `NODE_ENV === 'test'`.
   - `/api/auth/*` sets `Cache-Control: no-store` on all responses and configures `TRUST_PROXY` (`env.trustProxy`) explicitly for accurate client IP resolution behind reverse proxies.
   - `createAuthRateLimiter` (`backend/src/shared/middleware/rateLimit.ts`, backed by `express-rate-limit`) applies granular limits across `/api/auth/register` & `/api/auth/forgot-password` (`10`/15m), `/api/auth/login` & reset endpoints (`20`/15m), and `/api/auth/me` & `/api/auth/logout` (`120`/15m), returning `429 RATE_LIMIT_EXCEEDED`.
4. **Email Delivery (`backend/src/shared/email/`)**:
   - `SmtpEmailSender` uses `nodemailer` (`EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USERNAME`, `EMAIL_PASSWORD`, `EMAIL_FROM_NAME`, `APP_BASE_URL`).
   - Renders localized `en-US` and `pt-BR` HTML + plaintext templates with HTML-escaped user names; logs a structured `logger.warn` (without token or `resetUrl`) and skips delivery when SMTP credentials are absent.
5. **Data Isolation & Error Codes**:
   - Every query for `WorkSchedule`, `WorkSession`, and `TimeOffEntry` filters by `userId = req.userId`.
   - Domain errors include machine-readable `code` fields and optional `params` (`AppError` / `errorHandler.ts`) for frontend i18n mapping.

## Frontend Auth Foundation (`frontend/src/`)

- **Types & Validation (`src/types/auth.ts`, `src/utils/authValidation.ts`)**: Mirrors backend limits (`NAME_MIN_LENGTH = 2`, `NAME_MAX_LENGTH = 100`, `EMAIL_MAX_LENGTH = 254`, `PASSWORD_MIN_LENGTH = 8`, `PASSWORD_MAX_LENGTH = 128`) and exposes `validateName`, `validateEmail`, `getPasswordRuleStatus`, `validatePassword`, and `validateConfirmPassword`.
- **Auth Service (`src/services/authService.ts`)**: Wraps `/api/auth/me`, `/api/auth/login`, `/api/auth/register`, `/api/auth/logout`, `/api/auth/forgot-password`, `/api/auth/reset-password/validate`, and `/api/auth/reset-password` via `apiClient` (`withCredentials: true`).
- **401 Handling (`src/services/apiClient.ts`)**: Dispatches `AUTH_UNAUTHORIZED_EVENT` (`ttw:unauthorized`) when non-`/auth/` requests fail with `401`, allowing `AuthContext` to clear expired sessions without redirect loops.
- **AuthContext & Hook (`src/contexts/AuthContext.tsx`, `src/hooks/useAuth.ts`)**: Bootstraps current session via `authService.getMe()` on mount (setting `user = null` quietly on `401`) and exposes `user`, `loading`, `login`, `register`, `logout`, `setAuthenticatedUser`, and `refreshUser`.

## Frontend Auth Pages, Legal Pages & Routing (`frontend/src/`)

- **Shared Auth UI (`src/components/auth/`)**: `AuthLayout` (centered card + Back to Home link + `LanguageToggle` + Theme toggle), `PasswordRulesChecklist` (live feedback via `getPasswordRuleStatus`), and `authFormErrors.ts` (localized validation lookup).
- **Auth Pages (`src/pages/auth/`)**:
  - `LoginPage` (`/login`): Email (`autoComplete="email"`) & Password (`autoComplete="current-password"`), inline validation, `LoadingOverlay`, localized `translateApiError`, and safe relative `state.from` redirect (fallback `/tracking`).
  - `RegisterPage` (`/register`): Full name, Email, Password (`autoComplete="new-password"`) + `PasswordRulesChecklist`, Confirm password, mandatory Terms of Use (`/terms`) & Privacy Policy (`/privacy`) acceptance checkbox, and `/tracking` redirect on registration.
  - `ForgotPasswordPage` (`/forgot-password`): Requests reset email with `{ email, locale }` and displays confirmation state.
  - `ResetPasswordPage` (`/reset-password?token=...`): Validates token via `authService.validateResetToken`, handles invalid/expired states, submits new password, sets `setAuthenticatedUser(user)`, and redirects to `/tracking`.
- **Public Landing & Legal Pages**:
  - `LandingPage` (`/`) + `LandingMockups` + `PublicHeader` + `useReveal` (`IntersectionObserver` with `prefers-reduced-motion: reduce` support).
  - `PrivacyPolicyPage` (`/privacy`) & `TermsOfUsePage` (`/terms`) via `LegalLayout` (Forizi `contato@forizi.com.br`, LGPD rights, safe history back or `/` fallback).
- **Route Guards (`src/router/`)**:
  - `ProtectedRoute` wraps `/tracking`, `/schedule`, `/reports` inside `AppShell` (or redirects to `/login` with safe `from` state).
  - `PublicOnlyRoute` wraps `/login` and `/register` and redirects authenticated users to `/tracking`.
