# Mission Brief: Landing Page, Authentication & Password Recovery, Email Service, Legal Pages, and Full i18n

> **How to use this document in a fresh chat:**
> Start a clean session in `/home/wallace/git/forizi/MAIN_Time_To_Work/timetowork` and instruct the agent:
> *"Read `docs/MISSION_LANDING_AUTH_I18N.md`, `AGENTS.md`, and the relevant `.agents/` rules and ecosystem docs, then implement the entire mission end-to-end with high quality, security review, DBA review, `/browser` visual verification, and full `pnpm` builds/lint/tests."*

---

## 1. Current Baseline & Reference Project

- **Repository state**: Clean `main` branch (`d500965`). Package manager is **`pnpm`** (`pnpm --dir frontend ...`, `pnpm --dir backend ...`).
- **Existing routes today**:
  - Frontend (`frontend/src/router/AppRouter.tsx`): `/` (`DashboardPage` — labeled "Time Tracking"), `/schedule` (`SchedulePage`), `/reports` (`ReportsPage`), `*` (`NotFoundPage`).
  - Backend (`backend/src/app.ts` + `backend/src/shared/middleware/userContext.ts`): currently resolves `ttw_session` cookie if present or falls back to `PERSONAL_DEFAULT_EMAIL` (`local@timetowork.app`). **This fallback must be removed** for protected routes once authentication is implemented.
- **Reference project**: `/home/wallace/git/forizi/MAIN_meu_mes/meumes/`
  - Inspect (read-only! never modify `meumes`) for conventions regarding:
    - SMTP email setup (`meumes/backend/.env.example`, `EMAIL_USERNAME` & `EMAIL_PASSWORD`, `smtp.gmail.com:587`)
    - Auth views (`meumes/frontend/src/views/auth/{LoginView,RegisterView,ForgotPasswordView,ResetPasswordView}.vue`)
    - Legal pages (`meumes/frontend/src/views/legal/{PrivacyPolicyView,TermsOfUseView}.vue`) and Forizi legal copy in `meumes/frontend/src/locales/{en-US,pt-BR}.ts`.

---

## 2. Routing Architecture & Resolved Decisions

### 2.1 Public Routes (no login required)
| Route | Page | Notes |
|---|---|---|
| `/` | `LandingPage` | Public product landing page. Accessible even if logged in (top-right shows **"Go to Time Tracking"** / user action when authenticated, or **Login** + **Create Account** when logged out). |
| `/login` | `LoginPage` | Redirects to `/tracking` if already authenticated. |
| `/register` | `RegisterPage` | Redirects to `/tracking` if already authenticated. |
| `/forgot-password` | `ForgotPasswordPage` | Requests password reset email. |
| `/reset-password` | `ResetPasswordPage` | Reads `?token=...`, validates token with backend, sets new password, **automatically creates session & logs user in**, redirects to `/tracking`. |
| `/privacy` | `PrivacyPolicyPage` | Public Privacy Policy mentioning **Forizi** technical access. Linked from Landing Page & RegisterPage. |
| `/terms` | `TermsOfUsePage` | Public Terms of Use. Linked from Landing Page & RegisterPage. |

### 2.2 Protected App Routes (require valid session)
| Route | Page | Notes |
|---|---|---|
| `/tracking` | `DashboardPage` (Time Tracking) | **Main app screen** (previously mounted at `/`). Redirect unauthenticated users to `/login` (preserving safe internal redirect target if needed). |
| `/schedule` | `SchedulePage` | Work schedule configuration. |
| `/reports` | `ReportsPage` | Working-hours reports. |

### 2.3 Local Data Migration Note
- Existing local test rows under `local@timetowork.app` do **not** need to be migrated. Every newly registered user starts cleanly with their own default `WorkSchedule`.

---

## 3. Track 1 — Premium Public Landing Page (`/`)

Design and build a polished, portfolio-grade SaaS landing page matching TimeToWork's dark/light aesthetic:
- **Best-practice research**: Search the web briefly if helpful for modern SaaS landing page layout, visual hierarchy, and scroll-reveal patterns, then verify visually with `/browser` on desktop and mobile in both dark/light themes and `pt-BR`/`en-US`.
- **Top Navigation Bar**:
  - Brand logo & name (**Time to Work**).
  - Right side: **Language Toggle** (`PT-BR` / `EN-US`), Theme toggle (`dark`/`light`), **Login** button (`/login`), and primary **Create Account** CTA (`/register`) — switching cleanly to a **Open Time Tracking** CTA (`/tracking`) if a session is already active.
- **Hero Section**:
  - Clear, jargon-free explanation of what **Time to Work** does and why it exists: track `Start`, `Lunch`, `Return`, `End`, and additional time off in one click or manually, and immediately know your exact expected finish time and daily/monthly balance.
  - Primary CTA (**Get started free** -> `/register`) + secondary CTA (**Sign in** -> `/login` or **See how it works** smooth scroll).
- **Interactive / Code-Based Product Mockups (Not static screenshots)**:
  - Build crisp, responsive UI preview mockups directly in React + Tailwind that **automatically translate when switching PT/EN** and adapt cleanly to dark/light mode:
    1. **4-Card Workday Timeline + Live Expected Finish** preview (`Start`, `Lunch`, `Return`, `Expected finish` above `End`).
    2. **Additional Time Off & Daily Summary** preview (`Morning`, `Lunch`, `Afternoon`, `Time Off`, `Worked`, `Overtime` / `Owed`, plus monthly balance).
    3. **Smart Schedule & Tolerance Rules** preview (customizable workday, min lunch break, 12-min overtime/owed tolerance).
- **Scroll Effects & Micro-Interactions**:
  - Subtle scroll-triggered reveal animations (e.g., `IntersectionObserver` hook), smooth anchor scrolling, sticky translucent backdrop header, subtle background gradient glow — **strictly respecting `prefers-reduced-motion`**.
- **Usage Examples / "How It Works" Section**:
  - Simple 3-step or scenario walkthrough (e.g., *"Arrived 15 minutes late? TimeToWork recalculates your exact finishing time automatically."*).
- **Footer**:
  - **Time to Work** by **Forizi** (`contato@forizi.com.br`).
  - Public links to **Privacy Policy** (`/privacy`) and **Terms of Use** (`/terms`), plus language selector.

---

## 4. Track 2 — Authentication, Registration, Password Reset & Email Infrastructure

> Read `.agents/ecosystem/flow-auth-and-users.md` and `.agents/rules/code-style-backend.md` first.
> Engage **`dba`** for schema/migration review and **`security-reviewer`** to audit all auth/reset/session flows.

### 4.1 Database & Migrations (`backend/prisma/`)
- Never edit migrations manually — always use `npx prisma migrate dev --name <name>`.
- Update `schema.prisma` as needed:
  - Enforce safe database column bounds / indexes on `User` (`email` `@unique`, `name`, `passwordHash`), `Session`, and add **`PasswordResetToken`**:
    - `id` (UUID)
    - `userId` (UUID, FK -> `User`, `onDelete: Cascade`)
    - `tokenHash` (`@unique`, SHA-256 hex of raw token)
    - `expiresAt` (`DateTime @db.Timestamptz()`)
    - `usedAt` (`DateTime? @db.Timestamptz()`)
    - `createdAt` (`DateTime @default(now()) @db.Timestamptz()`)
    - Indexes on `[userId]` and `[expiresAt]`.

### 4.2 Field Limits & Strong Password Validation (Frontend + Backend)
Enforce identical bounds at both Zod/API boundaries and UI inputs (`maxLength`, inline error feedback) to prevent QA overflow bugs:
- **Name**: trimmed, required, **2–100 characters**.
- **Email**: trimmed, lowercased, valid email format, **max 254 characters**.
- **Password**: required, **8–128 characters**, **must contain**:
  - At least 1 letter (`[A-Za-z]`)
  - At least 1 digit (`[0-9]`)
  - At least 1 special character (`[^A-Za-z0-9\s]`)
- **Confirm Password** (Register & Reset): must match `password`.
- **Terms Consent** (Register): `acceptedTerms` boolean must be `true` — registration button disabled and backend rejects (`400`) if false.

### 4.3 Security & Session Architecture (`backend/src/modules/auth/`)
- **Password hashing**: Argon2id (`argon2` library) or `bcryptjs` (`cost >= 12`). Never store or log plaintext passwords or tokens. Never expose `passwordHash` in DTOs (`toUserDto`).
- **Session cookie (`ttw_session`)**:
  - 32 cryptographically random bytes (`crypto.randomBytes(32).toString('hex')`), SHA-256 hashed in `Session.tokenHash`.
  - Cookie flags: `httpOnly: true`, `sameSite: 'lax'`, `secure: env.nodeEnv === 'production'`, `path: '/'`, explicit `maxAge` (e.g., 7 or 30 days) matching `Session.expiresAt`.
- **Auth Middleware**:
  - `attachSessionUser` (optional session check if needed) & **`requireAuth`** middleware on all `/api/schedule`, `/api/sessions`, `/api/time-off` routes: rejects missing/expired/invalid sessions with **`401 Unauthorized`**.
  - Maintain strict `userId = req.userId` isolation across every repository & service.
- **Rate Limiting**:
  - Add rate limiting on `/api/auth/login`, `/api/auth/register`, `/api/auth/forgot-password`, and `/api/auth/reset-password` to mitigate brute force and email-spam abuse.
- **Endpoints**:
  - `POST /api/auth/register` -> validates fields + `acceptedTerms`, checks duplicate email (`409 ConflictError` with translatable error code), creates `User` + default `WorkSchedule` in transaction, issues session cookie, returns `201` `{ user }`.
  - `POST /api/auth/login` -> verifies credentials with generic `"Invalid email or password."` (`401`) on mismatch, creates `Session`, sets cookie, returns `200` `{ user }`.
  - `POST /api/auth/logout` -> deletes `Session` record matching current cookie hash, clears `ttw_session` cookie, returns `204`.
  - `GET /api/auth/me` -> requires auth, returns `200` `{ user }` (or `401`).
  - `POST /api/auth/forgot-password` -> validates email; **always returns generic `200`** to prevent account enumeration. If user exists: invalidates prior unused tokens for that user, generates 32-byte token, stores SHA-256 hash with 30-min expiry, sends reset email with `${APP_BASE_URL}/reset-password?token=${rawToken}`.
  - `GET /api/auth/reset-password/validate?token=...` -> validates token existence, `!usedAt`, and `expiresAt > now` (`200 { valid: true }` or `400` invalid/expired error code).
  - `POST /api/auth/reset-password` -> validates token + strong password + `confirmPassword`; atomically updates `User.passwordHash`, marks token used (or removes all reset tokens for user), revokes old sessions (security best practice), **creates a new `Session` and sets `ttw_session` cookie** so the user is logged in immediately, returns `200` `{ user }`.

### 4.4 Email Infrastructure (`backend/src/shared/email/`)
- Replicate `meumes` SMTP configuration structure:
  - Add environment variables to `backend/src/shared/config/env.ts`, `.env.example`, and `docker-compose.yml`:
    - `EMAIL_HOST` (default `smtp.gmail.com`)
    - `EMAIL_PORT` (default `587`)
    - `EMAIL_USERNAME`
    - `EMAIL_PASSWORD`
    - `EMAIL_FROM_NAME` (default `Time to Work`)
    - `APP_BASE_URL` (default `http://localhost:5173`)
  - Use `nodemailer` (`STARTTLS` on port `587`, `requireTLS: true`).
  - Support clean HTML + plaintext password-reset email template (localized via `locale` passed from frontend `'pt-BR' | 'en-US'`, or cleanly bilingual).
  - Keep unit/integration tests isolated via dependency injection (`IEmailSender` interface) so Jest never sends real emails, and handle missing SMTP credentials safely in dev without crashing startup.

### 4.5 Frontend Auth Pages & Guards (`frontend/src/`)
- **`AuthContext`** (`src/contexts/AuthContext.tsx`): bootstraps current user via `GET /api/auth/me` on app start, exposes `user`, `loading`, `login`, `register`, `logout`, `setAuthenticatedUser`.
- **Login Page (`/login`)**:
  - **IMPORTANT**: **Enable browser autocomplete/password-manager suggestions** on Login email & password fields (`autoComplete="email"`, `autoComplete="current-password"`) as explicitly requested! Keep `autoComplete="off"` on tracking/schedule/time-off forms.
  - Email + Password (with show/hide toggle), link to `/forgot-password`, link to `/register`, Language Toggle in top bar.
- **Register Page (`/register`)**:
  - Fields: `Name` (max 100), `Email` (max 254), `Password` (max 128, show/hide toggle + live requirement indicators: 8+ chars, letter, number, special char), `Confirm Password` (show/hide toggle).
  - **Mandatory checkbox** agreeing to [Terms of Use](/terms) and [Privacy Policy](/privacy) — submit blocked unless checked, with clear localized validation feedback.
  - Auto-logs in and navigates to `/tracking` on success.
- **Forgot Password Page (`/forgot-password`)**:
  - Matches Login layout, includes Language Toggle, shows clear confirmation state after submission.
- **Reset Password Page (`/reset-password`)**:
  - Validates `?token=...` immediately via `GET /api/auth/reset-password/validate` while showing loading state.
  - If invalid/expired, displays clear error state + button to request a new link (`/forgot-password`).
  - If valid, lets user enter strong `Password` + `Confirm Password`, submits to `POST /api/auth/reset-password`, updates `AuthContext`, and redirects straight into `/tracking` (no extra login step!).
- **Logout Control**:
  - Add clear Sign Out / Logout button in `AppShell` header alongside user name/email and Language Toggle.

---

## 5. Track 3 — Complete i18n (`pt-BR` & `en-US`) & Legal Pages

### 5.1 Locale System (`frontend/src/i18n/` or `locales/` + `I18nContext`)
- Reference structure from `/home/wallace/git/forizi/MAIN_meu_mes/meumes/frontend/src/locales/`:
  - Typed translation schema (`en-US.ts` and `pt-BR.ts` guaranteed to stay 100% in sync via TypeScript!).
- **Initial language detection**:
  1. Check `localStorage` (`ttw_locale`).
  2. If absent, inspect `navigator.languages` / `navigator.language`: if Portuguese (`pt`, `pt-BR`, `pt-PT`, etc.) -> **`pt-BR`**, otherwise default to **`en-US`**.
  3. Update `document.documentElement.lang` whenever locale changes.
- **Language Toggle visibility**:
  - Must appear in the header/top bar on:
    - **Landing Page (`/`)**
    - **Login (`/login`)**
    - **Register (`/register`)**
    - **Forgot / Reset Password (`/forgot-password`, `/reset-password`)**
    - **Terms & Privacy (`/terms`, `/privacy`)**
    - **Authenticated App (`AppShell` — `/tracking`, `/schedule`, `/reports`)**

### 5.2 Full Translation Scope (Zero Untranslated UI Strings)
Translate every visible string across the entire application into natural, idiomatic **Brazilian Portuguese (`pt-BR`)** and **US English (`en-US`)**:
- Navigation items (`Time Tracking` / `Registro de Ponto`, `Schedule` / `Jornada`, `Reports` / `Relatórios`), page titles, headers, footers.
- Auth forms, password rule indicators, Forgot/Reset Password states, Terms checkbox, Legal pages.
- Landing page copy, hero, interactive mockups, usage examples, footer.
- `WorkdayCard` (`Start`/`Início`, `Lunch`/`Almoço`, `Return`/`Retorno`, `End`/`Saída`, `Expected finish`/`Previsão de saída`, Lock/Unlock banner & tooltips).
- `TimeOffBar` (`Time Off` / `Ausências`, quick start, manual form, duration preview, edit/delete tooltips).
- `DailySummaryCard` (`Daily Summary` / `Resumo do Dia`, `Morning` / `Manhã`, `Lunch` / `Almoço`, `Afternoon` / `Tarde`, `Time Off` / `Ausências`, `Worked` / `Trabalhado`, `Overtime` / `Hora extra`, `Owed` / `Atraso`, `Monthly Balance` / `Saldo do Mês`).
- `SchedulePage` (Timezone, Expected times, Daily minutes, Min lunch, Overtime/Owed tolerance, Sunday-first weekday abbreviations `Dom..Sáb` / `Sun..Sat`).
- `ReportsPage`, `NotFoundPage`, `ConfirmDialog` (`Confirm`/`Confirmar`, `Cancel`/`Cancelar`), `Modal` (`Cancel`/`Cancelar`, `Save`/`Salvar`), `LoadingOverlay` messages.
- **Validation messages, inline errors, toast notifications, AND API error responses**:
  - Standardize backend errors with stable machine-readable `code` fields (e.g., `AUTH_INVALID_CREDENTIALS`, `AUTH_EMAIL_IN_USE`, `AUTH_RESET_TOKEN_INVALID`, `SESSION_CHRONOLOGY_ERROR`, etc.) or map known domain error codes cleanly in the frontend so every error toast/banner renders in the user's active language!

### 5.3 Privacy Policy (`/privacy`) & Terms of Use (`/terms`)
- Public routes accessible from Landing Page footer and RegisterPage checkbox links, featuring a back navigation button + Language Toggle.
- Adapt content cleanly from `meumes` (`PrivacyPolicyView.vue` & `TermsOfUseView.vue` + `locales/{pt-BR,en-US}.ts`) for **Time to Work**:
  - Developed and operated by **Forizi** (`contato@forizi.com.br`), Brazilian company, governed by the laws of Brazil (Judicial District of São Paulo, State of São Paulo, Brazil).
  - Explicitly state that **Forizi** has restricted technical access to stored database/operational records strictly for infrastructure maintenance, technical support, security, and bug resolution — and will never sell, rent, or share user data for advertising.
  - Clearly describe data stored (`name`, `email`, encrypted `passwordHash`, `WorkSchedule`, `WorkSession`, `TimeOffEntry`, `Session` cookies), LGPD/user rights (access, correction, deletion), and contact channel (`contato@forizi.com.br`).

---

## 6. Coding Standards, Agents & Verification Checklist

Follow all workspace rules without exception:
- **Backend (`code-style-backend.md`)**: `Router -> Controller -> Service -> Repository -> Prisma`; strict `userId` isolation; explicit DTOs; Zod/typed validation; no `any`, no `var`, no `console.log`, no manual migrations.
- **Frontend (`code-style-frontend.md` & `ui-components.md`)**: reuse `components/ui/`; `curly: multi` (single-statement `if`/`else`/`for`/`while` without `{}`); early returns; vertical blank lines around `if`/`for`/`while`; lookup objects over `if/else` or `switch` chains; no `any`, no `var`, no `.then().catch()`, no duplicate submits while loading.
- **Ecosystem Docs**: Update `.agents/ecosystem/flow-auth-and-users.md`, `flow-ui-system.md`, `flow-work-tracking.md`, and `.agents/rules/timetowork-ecosystem.md` to reflect all implemented routes, auth/email flows, and i18n.
- **Specialist Agents**:
  - Run **`dba`** review on schema/migrations.
  - Run **`security-reviewer`** audit on auth, cookies, password hashing, reset token lifecycle, rate limiting, and `userId` isolation.
  - Run **`browser`** subagent / visual inspection across `/` (Landing), `/login`, `/register`, `/forgot-password`, `/reset-password`, `/privacy`, `/terms`, `/tracking`, `/schedule`, `/reports` in both `pt-BR` and `en-US` and desktop + mobile viewports.
- **Verification**:
  - `pnpm --dir backend run build` & `pnpm --dir backend test`
  - `pnpm --dir frontend run build` & `pnpm --dir frontend run lint` & `pnpm --dir frontend test`
- **Git rule**: Follow `AGENTS.md` — do **not** run `git commit` or `git push` unless explicitly asked by the user in the new session.
