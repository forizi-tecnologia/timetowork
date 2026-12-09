# flow-auth-and-users

Authentication, session management, and multi-user isolation architecture.

## Design Goals

- Simple email + password authentication for personal use initially, with clean `userId` isolation from day 1 so multi-user expansion requires zero schema rewrites.

## Security Requirements

1. **Password Hashing**: Hash passwords using Argon2id (or bcrypt cost >= 12) before saving `User.passwordHash`. Never store or log plaintext passwords. Never include `passwordHash` in any DTO or error payload.
2. **Session Management**:
   - Issue a cryptographically random opaque session token (or signed token backed by `Session` table) stored in an `HttpOnly`, `SameSite=Lax`, `Secure` (in production) cookie.
   - Store only the SHA-256 hash (`Session.tokenHash`) in PostgreSQL so database read compromise does not expose active bearer tokens.
   - Support logout (`DELETE` / revoke `Session` record and clear cookie) and session expiration (`expiresAt`).
3. **Protected Routes**:
   - Backend `requireAuth` middleware validates session cookie, checks `expiresAt > now`, attaches `req.userId`, and rejects unauthenticated requests with `401`.
   - Frontend protected route wrapper redirects unauthenticated visitors to `/login` (preserving intended destination safely — relative paths only to prevent open redirect).
4. **Data Isolation**:
   - Every query for `WorkSchedule`, `WorkSession`, and `TimeOffEntry` filters by `userId = req.userId`.
   - Default `WorkSchedule` (60 min minimum lunch, default timezone) can be seeded/initialized upon user registration.
