# TimeToWork

Personal working-hours tracking web/PWA app (multi-user ready with strict `userId` isolation). Users log daily events (`Start`, `Lunch`, `Return`, `End`), snack breaks, and time off, configure continuous/split schedules, and track expected finishing time and reports.

## Stack

- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS + React Router + Axios + PWA + Vitest (`frontend/`)
- **Backend**: Node.js 26.x + Express + TypeScript + Prisma ORM + PostgreSQL 17 + Jest (`backend/`)
- **Infra**: Docker + Docker Compose (`docker-compose.yml`)

## Local Environments

- Frontend dev: `http://localhost:5173`
- Backend API: `http://localhost:4000` (`GET /api/health`)
- PostgreSQL 17: `localhost:5432`, db `timetowork` (Docker container `timetowork-db`)

## Commands

```bash
# backend
pnpm --dir backend run build
pnpm --dir backend test

# frontend
pnpm --dir frontend run lint
pnpm --dir frontend run build
pnpm --dir frontend test

# e2e (local only, isolated timetowork_e2e DB)
pnpm --dir e2e test
pnpm --dir e2e run test:ui
```

## Git

- Branches: `main` (production), `TTW*`, `feature/*`, `fix/*`, `chore/*`. PR description in English.
- `gh`: `gh auth switch --user forizi-tecnologia` with explicit `--repo forizi-tecnologia/timetowork`.
- Never run `git commit`/`push` without explicit request (except `/pipeline`).

## AI Harness Navigation (`.agents/`)

- **Centralized plugins (`forizi-core`, `stack-node-react`)**: `.agents/plugins.json`
- **Pipeline & guard contract**: `.agents/harness.json`
- **Ecosystem map & flow index**: `.agents/rules/timetowork-ecosystem.md` -> `.agents/ecosystem/flow-*.md`
- **Project & UI overrides (win over plugins)**: `.agents/rules/project-overrides.md`, `.agents/rules/ui-components.md`
