# flow-admin

Admin management endpoints (`rules = 1`) and automatic backend exception persistence (`ErrorLog`).

## Access Control

- All `/api/admin/*` routes are protected by `requireAuth` followed by `requireAdmin` (`createRequireAdminMiddleware` in `backend/src/shared/middleware/userContext.ts`).
- Unauthenticated requests fail with `401 UNAUTHORIZED`.
- Authenticated users with `User.rules !== 1` fail with `403 ADMIN_FORBIDDEN` (`ForbiddenError`).
- `User.rules` defaults to `0` at the database level and is never accepted in registration payloads.

## Implemented Backend Endpoints (`backend/src/modules/admin/`)

- `GET /api/admin/users`: Returns `{ users: AdminUserDto[] }` ordered by `createdAt DESC`, selecting only `id`, `name`, `email`, `rules`, `createdAt`, and `lastLoginAt` (`passwordHash` is never selected or returned).
- `DELETE /api/admin/users/:userId`:
  - Validates `:userId` as a UUID (`400 ADMIN_INVALID_USER_ID`).
  - Blocks self-deletion (`targetUserId === req.userId`, `400 ADMIN_CANNOT_DELETE_SELF`).
  - Requires `confirmation` matching `'confirmo'` or `'confirm'` (case-insensitive, `400 AUTH_DELETE_CONFIRMATION_INVALID`).
  - Deletes the target user (`404 ADMIN_USER_NOT_FOUND` if missing; `204` on success, cascading sessions, schedules, work sessions, time off, and setting `ErrorLog.userId` to `null`).
- `GET /api/admin/error-logs`: Returns `{ logs: AdminErrorLogDto[] }` ordered by `createdAt DESC`.
  - `limit`: defaults to `100`, clamped to `1..500` (`400 ADMIN_INVALID_LOG_LIMIT` if non-numeric).
  - `from` / `to`: optional ISO timestamps (`400 ADMIN_INVALID_LOG_DATE` if invalid or `from > to`).
  - `date`: optional `YYYY-MM-DD` (validated via `parseWorkDate`, converted to full UTC day range when `from`/`to` are absent).

## Automatic Exception Persistence (`ErrorLog`)

- Handled in `createErrorHandler` (`backend/src/shared/middleware/errorHandler.ts`) backed by `ErrorLogRepository` (`backend/src/modules/admin/errorLog.repository.ts`).
- Persists fire-and-forget for all `AppError` responses and unexpected `500`/Prisma errors (extracting `err.code` such as `P2002` when available), catching persistence errors without blocking HTTP responses.
- Skips persisting ONLY `GET /api/auth/me` with `401 UNAUTHORIZED` (normal anonymous session check).
- In `NODE_ENV === 'test'`, skips DB persistence unless `errorLogRepository` is explicitly injected via `AppDependencies`.
- `sanitizeRequestContext` extracts non-empty `query`, `params`, and `body`, redacting keys matching `/password|confirmPassword|token|secret|authorization|cookie|hash/i` to `'[REDACTED]'`, truncating strings > 500 characters, and bounding recursion depth.
- `resolveErrorUserEmail` captures `req.userEmail` when authenticated or normalizes `req.body.email` on unauthenticated auth attempts.
