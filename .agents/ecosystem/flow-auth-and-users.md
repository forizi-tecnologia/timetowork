# flow-auth-and-users

Authentication, password recovery, session management, email delivery, and multi-user isolation architecture.

## Design Goals

- Email + password and Google Identity Services (GIS ID token + nonce) authentication with strict `userId` isolation across all user-owned entities (`WorkSchedule`, `WorkSession`, `TimeOffEntry`, `SnackBreakEntry`, `Session`, `PasswordResetToken`, `UserExternalLogin`).
- `User.secondaryEmail` (unique nullable) stores the previous primary email when linking/promoting a Google email; password login and password reset accept either `email` or `secondaryEmail`.
- `User.hasPassword` defaults to `true`; Google-only accounts receive a random 32-byte bcrypt hash and `hasPassword = false` until setting or resetting a password.
- `UserExternalLogin` stores `(provider, providerUserId)` (Google `sub` as stable identity, never exposed in `UserDto`) with `@@unique([userId, provider])` and `@@unique([provider, providerUserId])`.
- No default-user fallback on protected API routes (`401 UNAUTHORIZED` when unauthenticated or expired).

## Implemented Backend Endpoints (`backend/src/modules/auth/`)

- `POST /api/auth/register`: Validates `name` (2–100 chars), `email` (trimmed, lowercased, max 254 chars), strong `password` (8–128 chars, letter + digit + special char), `confirmPassword`, and `acceptedTerms: true`; checks uniqueness across both `email` and `secondaryEmail` under a sorted `pg_advisory_xact_lock(hashtext(...))`; creates `User` (DB defaults `rules = 0`, `hasPassword = true`, sets `lastLoginAt`) + default `WorkSchedule` atomically in a Prisma transaction; issues `ttw_session` cookie; returns `201 { user }`. Duplicate email throws `409 AUTH_EMAIL_IN_USE`.
- `POST /api/auth/login`: Looks up user by `email` or `secondaryEmail`; verifies `hasPassword === true` and credentials with `bcryptjs` (cost 12) and constant-time dummy comparison when user does not exist or is Google-only; returns `401 AUTH_INVALID_CREDENTIALS` on mismatch; updates `User.lastLoginAt`, creates `Session`, and sets `ttw_session` cookie; returns `200 { user }` (with `rules`, `secondaryEmail`, `hasPassword`, `googleLinked`, `googleEmail`, and `lastLoginAt`).
- `POST /api/auth/logout`: Deletes `Session` matching hashed cookie token and clears `ttw_session` cookie (`204`).
- `GET /api/auth/me`: Protected by `requireAuth`; returns `200 { user }` (`UserDto` never includes `passwordHash` or `providerUserId`).
- `PATCH /api/auth/profile`: Protected by `requireAuth` (rate limit `120`/15m); validates `name` (2–100 chars, `AUTH_NAME_INVALID`), updates `User.name`, and returns `200 { user }`.
- `PATCH /api/auth/password`: Protected by `requireAuth` (rate limit `20`/15m); validates strong `password` + `confirmPassword`, hashes with SHA-256 + `bcryptjs`, atomically updates `User.passwordHash` and sets `User.hasPassword = true`, revokes prior sessions, issues a new session + `ttw_session` cookie, and returns `200 { user }`.
- `DELETE /api/auth/account`: Protected by `requireAuth` (rate limit `10`/15m); validates `confirmation` (`'confirmo'` or `'confirm'`, `AUTH_DELETE_CONFIRMATION_INVALID`), deletes `User` (cascading all user-owned records), clears `ttw_session` cookie, and returns `204`.
- `POST /api/auth/forgot-password`: Validates `email` and optional `locale` (`'pt-BR' | 'en-US'`); looks up by `email` or `secondaryEmail`; always returns `200 { ok: true }` to prevent account enumeration. For existing users, transactionally replaces prior unused reset tokens (`createPasswordResetTokenReplacingUnused`) with a 32-byte SHA-256 hashed token with 30-minute expiry (`PasswordResetToken`), and dispatches a localized reset email asynchronously via `IEmailSender` (`SmtpEmailSender`) to the requested address (plus a security notice without token to primary `user.email` if requested via `secondaryEmail`), cleaning up the token if delivery fails.
- `GET /api/auth/reset-password/validate?token=...`: Checks token format (`<= 128` chars), existence, `!usedAt`, and `expiresAt > now` (`200 { valid: true }` or `400 AUTH_RESET_TOKEN_INVALID` / `AUTH_RESET_TOKEN_EXPIRED`).
- `POST /api/auth/reset-password`: Validates token and strong password + `confirmPassword`; atomically claims the unused, non-expired token (`updateMany` where `usedAt: null, expiresAt > now`), updates `User.passwordHash` and sets `User.hasPassword = true`, deletes remaining unused reset tokens for the user, revokes all prior `Session` rows, creates a new `Session` and sets `ttw_session` cookie, returning `200 { user }`.

## Google Identity Services (GIS) Endpoints (`backend/src/modules/auth/`)

- `GET /api/auth/google/config`: Public (`120`/15m); returns `200 { enabled, clientId }` from `GOOGLE_CLIENT_ID` (never throws `400` when disabled so `ErrorLog` is not polluted).
- `POST /api/auth/google/nonce`: Public (`60`/15m); requires `GOOGLE_CLIENT_ID` (`400 AUTH_GOOGLE_NOT_CONFIGURED`); generates 32 random bytes `base64url` and stores in HttpOnly cookie `ttw_google_nonce` (`Max-Age` 5 min, `SameSite=Strict` in prod / `Lax` in dev, `Secure` in prod); returns `200 { nonce, clientId }`.
- `POST /api/auth/google`: Public (`20`/15m); validates `{ credential, locale? }`, always clears `ttw_google_nonce`, verifies ID token locally via `GoogleIdTokenValidator` (`google-auth-library` `OAuth2Client` + `iss`, `aud`, `azp`, `email`, `email_verified === true`, `sub`, timing-safe `nonce`). Any credential/nonce error returns generic `401 AUTH_GOOGLE_INVALID_CREDENTIAL`. Inside transaction + `pg_advisory_xact_lock`:
  1. Match `(google, sub)` -> logs in, updates snapshot, and promotes changed Google email when current `user.email` matches previous snapshot and target email is free (`AuditLog` `GOOGLE_EMAIL_PROMOTED`).
  2. Match verified email on `email` or `secondaryEmail` (single match without existing Google link) -> links `UserExternalLogin`, records `AuditLog` `GOOGLE_LINKED`, sends notice email to `user.email`, and logs in (note: password signup does not verify email, matching Meu Mês semantics).
  3. No match -> creates `User` (`hasPassword = false`, random 32-byte password hash), default `WorkSchedule`, `UserExternalLogin`, and `AuditLog` `GOOGLE_ACCOUNT_CREATED`.
- `POST /api/auth/google/link/preview`: Protected (`requireAuth`, `20`/15m); validates ID token and `ttw_google_nonce` **without** clearing the cookie; enforces no `sub`/email conflicts (`409`); returns `200 { googleEmail, emailWillChange, currentEmail }`.
- `POST /api/auth/google/link`: Protected (`requireAuth`, `20`/15m); always clears `ttw_google_nonce`; links or promotes Google email (`email <-> secondaryEmail` swap or `secondaryEmail = previousEmail`), records `AuditLog` (`GOOGLE_LINKED` / `GOOGLE_EMAIL_PROMOTED`), sends notice email to `previousEmail`, and returns `200 { user }`.
- `POST /api/auth/google/unlink`: Protected (`requireAuth`, `10`/15m); rejects `404 AUTH_GOOGLE_NOT_LINKED` if not connected and `400 AUTH_GOOGLE_PASSWORD_REQUIRED` if `!user.hasPassword`; deletes `UserExternalLogin` without reverting emails, records `AuditLog` `GOOGLE_UNLINKED`, sends notice email to `user.email`, and returns `200 { user }`.

## Security & Infrastructure Requirements

1. **Password Hashing**: Pre-hashes passwords with SHA-256 (base64) before `bcryptjs` with cost `12` (`BCRYPT_COST = 12`) to avoid bcrypt's 72-byte truncation limit. Never store or log plaintext passwords or tokens. Never expose `passwordHash` in `UserDto` (`toUserDto`).
2. **Session Management**:
   - Cryptographically random 32-byte opaque session token (`crypto.randomBytes(32).toString('hex')`) stored in `ttw_session` cookie (`HttpOnly`, `SameSite=Lax`, `Secure` in production, `Path=/`, `maxAge` matching `SESSION_TTL_DAYS`).
   - Only SHA-256 hex digest (`Session.tokenHash`) is stored in PostgreSQL.
3. **Protected Routes, Admin Guard, Caching & Rate Limiting**:
   - `createRequireAuthMiddleware` (`backend/src/shared/middleware/userContext.ts`) validates `ttw_session`, verifies `expiresAt > now`, attaches `req.userId`, `req.userEmail`, and `req.userRules`, and rejects unauthenticated requests with `401 UNAUTHORIZED`. Test override `resolveTestUserId` is only honored when `NODE_ENV === 'test'`.
   - `createRequireAdminMiddleware` (`backend/src/shared/middleware/userContext.ts`) runs after `requireAuth` and verifies `rules === 1` (`ADMIN_RULE_VALUE`), throwing `403 ADMIN_FORBIDDEN` for non-admin users (supports `resolveTestUserRules` in `NODE_ENV === 'test'`).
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
- **Auth Service (`src/services/authService.ts`)**: Wraps `/api/auth/me`, `/api/auth/login`, `/api/auth/register`, `/api/auth/logout`, `/api/auth/forgot-password`, `/api/auth/reset-password/validate`, `/api/auth/reset-password`, and Google Identity endpoints (`/api/auth/google/config`, `/api/auth/google/nonce`, `/api/auth/google`, `/api/auth/google/link/preview`, `/api/auth/google/link`, `/api/auth/google/unlink`) via `apiClient` (`withCredentials: true`).
- **Google Identity Hook (`src/hooks/useGoogleIdentity.ts`) & Component (`src/components/auth/GoogleSignInSection.tsx`)**: Loads `https://accounts.google.com/gsi/client` once, resolves runtime `clientId` from `/api/auth/google/config` (with optional `VITE_GOOGLE_CLIENT_ID` override), fetches single-use nonce, renders official GIS button with locale sync and 5s fallback timeout, and automatically refreshes nonce on failure.
- **401 Handling (`src/services/apiClient.ts`)**: Dispatches `AUTH_UNAUTHORIZED_EVENT` (`ttw:unauthorized`) when non-`/auth/` requests fail with `401`, allowing `AuthContext` to clear expired sessions without redirect loops.
- **AuthContext & Hook (`src/contexts/AuthContext.tsx`, `src/hooks/useAuth.ts`)**: Bootstraps current session via `authService.getMe()` on mount (setting `user = null` quietly on `401`) and exposes `user`, `loading`, `login`, `loginWithGoogle`, `register`, `logout`, `setAuthenticatedUser`, and `refreshUser`.

## Frontend Auth Pages, Legal Pages & Routing (`frontend/src/`)

- **Shared Auth UI (`src/components/auth/`)**: `AuthLayout` (centered card + Back to Home link + `LanguageToggle` + Theme toggle), `GoogleSignInSection`, `PasswordRulesChecklist` (live feedback via `getPasswordRuleStatus`), and `authFormErrors.ts` (localized validation lookup).
- **Auth Pages (`src/pages/auth/`)**:
  - `LoginPage` (`/login`): Google Sign-In button + divider (when `GOOGLE_CLIENT_ID` is configured) above Email (`autoComplete="email"`) & Password (`autoComplete="current-password"`), inline validation, `LoadingOverlay`, localized `translateApiError`, and safe relative `state.from` redirect (fallback `/tracking`).
  - `RegisterPage` (`/register`): Google Sign-In button + Terms/Privacy notice + divider above Full name, Email, Password (`autoComplete="new-password"`) + `PasswordRulesChecklist`, Confirm password, mandatory Terms of Use (`/terms`) & Privacy Policy (`/privacy`) acceptance checkbox, and `/tracking` redirect on registration.
  - `ProfilePage` (`/profile`): Displays read-only `secondaryEmail` when present, **Google Account** connect/disconnect card (`previewGoogleLink` -> primary-email-change `ConfirmDialog` -> `linkGoogle`, and `unlinkGoogle` `ConfirmDialog` guarded by `hasPassword`), adapts password card between `"Set Password"` (`!hasPassword`) and `"Change Password"` (`hasPassword`), and provides navigation buttons to `/terms` (Terms of Use) and `/privacy` (Privacy Policy).
  - `ForgotPasswordPage` (`/forgot-password`): Requests reset email with `{ email, locale }` and displays confirmation state.
  - `ResetPasswordPage` (`/reset-password?token=...`): Validates token via `authService.validateResetToken`, handles invalid/expired states, submits new password, sets `setAuthenticatedUser(user)`, and redirects to `/tracking`.
- **Public Landing & Legal Pages**:
  - `LandingPage` (`/`) + `LandingMockups` + `PublicHeader` + `useReveal` (`IntersectionObserver` with `prefers-reduced-motion: reduce` support).
  - `PrivacyPolicyPage` (`/privacy`) & `TermsOfUsePage` (`/terms`) via `LegalLayout` (Forizi `contato@forizi.com.br`, LGPD rights, safe history back or `/` fallback).
- **Route Guards (`src/router/`)**:
  - `RootRouteView` (`/`) waits for session bootstrap in standalone PWA mode (`display-mode: standalone` / `navigator.standalone`) and redirects authenticated users directly to `/tracking` (`manifest.start_url` is also `/tracking`).
  - `ProtectedRoute` wraps `/tracking`, `/schedule`, `/reports`, `/profile` inside `AppShell` (or redirects to `/login` with safe `from` state).
  - `AdminRoute` guards `/admin`, redirecting non-admin users (`user.rules !== 1`) to `/tracking`.
  - `PublicOnlyRoute` wraps `/login` and `/register` and redirects authenticated users to `/tracking`.

## Admin Area & Backend Error Logging (`backend/src/modules/admin/`, `errorHandler.ts`)

- **Role & Last Login Tracking (`User.rules`, `User.lastLoginAt`)**:
  - `User.rules` defaults to `0` (`rules = 1` grants admin access). Signup and profile updates never accept `rules`.
  - `User.lastLoginAt` is set on registration and updated on successful login.
  - `createRequireAdminMiddleware` enforces `req.userId` (`401 UNAUTHORIZED`) and `rules === 1` (`403 ADMIN_FORBIDDEN`) server-side on all `/api/admin/*` routes.
- **Admin Endpoints (`/api/admin/*`)**:
  - `GET /api/admin/users`: Lists users (`id`, `name`, `email`, `rules`, `createdAt`, `lastLoginAt` — never `passwordHash`).
  - `DELETE /api/admin/users/:userId`: Validates UUID, blocks self-deletion (`400 ADMIN_CANNOT_DELETE_SELF`), requires `'confirmo'`/`'confirm'` (`400 AUTH_DELETE_CONFIRMATION_INVALID`), and deletes the user (`204`, preserving historical `ErrorLog` rows with `userId = null` via `onDelete: SetNull`).
  - `GET /api/admin/error-logs`: Lists backend exceptions ordered by `createdAt desc` with optional `date` (`YYYY-MM-DD`) / `from` / `to` and `limit` filters.
- **Automatic Exception Persistence (`ErrorLog`)**:
  - `createErrorHandler` persists all `AppError` and unexpected `500`/Prisma errors asynchronously (fire-and-forget) with sanitized `requestContext` (redacting passwords, tokens, cookies, hashes, credentials, and nonces) and resolved `userEmail`, excluding only `401 UNAUTHORIZED` on `GET /api/auth/me`.
  - `AdminLogsTab` + `errorLogExport.ts` provide date filtering, clipboard copy, and `.md` / `.json` downloads for AI-assisted debugging.
