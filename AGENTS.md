# TimeToWork

Personal working-hours tracking application (multi-user ready with strict `userId` data isolation). Helps users register daily work events (`Start`, `Lunch`, `Return`, `End`) and additional time off, validate chronological rules, calculate expected finishing time based on configured schedules, and generate daily work reports.

## Tech Stack

- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS + React Router + Axios + PWA (`vite-plugin-pwa`) + Vitest
- **Backend**: Node.js 26.x + Express + TypeScript + Prisma ORM + PostgreSQL 17 + Jest
- **Infrastructure**: Docker + Docker Compose (local dev & VPS deployment)

## Monorepo Structure

```
/
├── frontend/          React 19 SPA (PWA)
├── backend/           Node.js 26 + Express + Prisma API + tests
├── docker-compose.yml Local & production container orchestration
├── AGENTS.md          Main AI navigation index
└── .agents/           Project-specific AI agents, rules, ecosystem flows, skills, hooks
```

## Core Domain Entities

- **User**: Authenticated user account (`id`, `email`, `passwordHash`, `name`). All domain queries isolate by `userId`.
- **Session**: Server-backed session record (`tokenHash`, `expiresAt`, `userId`) for secure session management and revocation.
- **WorkSchedule**: User's expected schedule (`timezone`, `scheduleType` `CONTINUOUS`/`SPLIT`, `workingDays`, expected start/lunch/end times, `expectedDailyMinutes`, `minLunchMinutes` defaulting to `60`).
- **WorkSession**: Daily tracking record (`userId`, `workDate`, `startTime`, `lunchTime`, `returnTime`, `endTime`, `notes`). Supports partially completed workdays.
- **TimeOffEntry**: Additional interruption during a `WorkSession` (`workSessionId`, `userId`, `startTime`, `endTime`, `reason`).

## Backend Architecture (`backend/src/`)

```
src/
├── modules/
│   ├── health/        Health check endpoint (`GET /api/health`)
│   ├── auth/          (Planned) Email/password auth, hashing, sessions, guards
│   ├── schedules/     (Planned) WorkSchedule CRUD & validation
│   ├── sessions/      (Planned) WorkSession one-click/manual tracking & business rules
│   ├── time-off/      (Planned) TimeOffEntry CRUD & overlap validation
│   └── reports/       (Planned) Daily & period working-time reports
├── shared/
│   ├── config/        Environment parsing & app configuration
│   ├── database/      Prisma client lifecycle
│   ├── errors/        AppError hierarchy (`ValidationError`, `NotFoundError`, `UnauthorizedError`, `ConflictError`)
│   ├── middleware/    Error handler, async wrapper, auth/rate-limit middlewares
│   └── utils/         Pure domain helpers (time math, formatting)
├── app.ts             Express application factory (testable without listening)
└── server.ts          HTTP server entrypoint & graceful shutdown
```

Layers: `Router -> Controller -> Service -> Repository -> Prisma (PostgreSQL)` (never skip layers).

## Frontend Architecture (`frontend/src/`)

```
src/
├── components/
│   ├── ui/            Reusable UI component library (Button, Input, Select, Card, Modal, ConfirmDialog, LoadingSpinner, LoadingOverlay, NotificationContainer)
│   └── layout/        Application shell (AppShell, navigation, responsive header)
├── contexts/          Global UI contexts (LoadingContext, NotificationContext, AuthContext)
├── hooks/             Reusable React hooks
├── pages/             Route-level views (DashboardPage, SchedulePage, ReportsPage, etc.)
├── router/            React Router configuration & protected route guards
├── services/          Axios API client & HTTP-only service modules
├── types/             Shared TypeScript interfaces and domain DTO types
└── utils/             Pure formatting and time calculation helpers
```

Layers: `Page/Component -> Hook/Context -> Service -> Axios API`.

## Local Development Environments

- **Frontend dev**: `http://localhost:5173`
- **Backend API**: `http://localhost:4000` (`GET /api/health`)
- **PostgreSQL 17**: `localhost:5432`, database `timetowork`

## Core Conventions

- Code, identifiers, types, comments (minimal — prefer self-documenting names), and tests in **English**.
- Strict TypeScript (`strict: true`, no `any`).
- Explicit DTOs/serializers in backend services — never return raw Prisma entities containing sensitive fields (such as `passwordHash`).
- Entity-specific feedback messages (`"Work schedule saved."`, `"Time entry saved."`) — never generic messages (`"Saved successfully."`).
- Never commit `.env` or secrets. AI agents never run `git commit` or `git push` unless explicitly instructed by the user.

## AI Infrastructure Navigation (`.agents/`)

- Primary agent: **`orchestrator`** (`.agents/agents/orchestrator/agent.md`, `mainAgent: true`). Follow the orchestrator workflow when working in this repository (or launch directly via `agy --agent orchestrator` / `/agents`).
- Specialist subagents (`mainAgent: false`, `subagent: true`): `frontend-dev`, `backend-dev`, `security-reviewer`, `dba` in `.agents/agents/`.
- Ecosystem map & flow index: `.agents/rules/timetowork-ecosystem.md`
- Coding standards: `.agents/rules/code-style-frontend.md`, `.agents/rules/code-style-backend.md`, `.agents/rules/ui-components.md`
- Skills: `code-review`, `testing`, `pipeline` in `.agents/skills/`
