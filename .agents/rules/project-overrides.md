---
trigger: always_on
description: "Project-specific overrides and domain rules for TimeToWork (Node.js 26 + Express + Prisma + PostgreSQL 17 + React 19 + Tailwind + Storybook)."
---

# Project Overrides — TimeToWork

Supplements the central plugins (`forizi-core`, `stack-node-react`) with TimeToWork-specific rules:

## Backend & Database (Node.js 26 + Express + Prisma + PostgreSQL 17)

- **Language**: all code, identifiers, types, and tests in **English**.
- **PostgreSQL Docker environment**: PostgreSQL runs inside the local `timetowork-db` container on `localhost:5432` even when `pg_isready` is absent on the host — verify via `docker ps` / `prisma migrate status` before assuming `prisma migrate dev` is unavailable.
- **Chronological & schedule rules**: enforce `Start < Lunch < Return < End`, configurable minimum lunch duration (`minLunchMinutes` defaulting to `60`), non-overlapping `TimeOffEntry`, snack-break rules, and expected finish calculations in domain services.
- **Timestamps & timezones**: store event instants in `TIMESTAMPTZ` (`DateTime`), work dates in `@db.Date`, and user IANA `timezone` in `WorkSchedule`.
- **Error mapping & isolation**: throw typed `AppError` subclasses (`ValidationError`, `NotFoundError`, `UnauthorizedError`, `ConflictError`). Never expose `passwordHash` or internal tokens; return `NotFoundError` for cross-user access.

## Frontend (React 19 + TypeScript + Tailwind + Storybook)

- **Reusable primitives**: always reuse `src/components/ui/` primitives (`Button`, `Input`, `EmailInput`, `PasswordInput`, `Select`, `TimeInput`, `DatePicker`, `Card`, `Modal`, `ConfirmDialog`, `LoadingSpinner`, `LoadingOverlay`, `NotificationContainer`, `LanguageToggle`) — follow `.agents/rules/ui-components.md`.
- **Storybook (`/ui`)**: keep `frontend/src/**/*.stories.tsx` updated whenever UI primitives change.
- **Feedback messages**: never include `"successfully"` or `"com sucesso"` in success notifications — always name the entity/action (`"Work schedule saved."`, `"Time entry saved."`, `"Time off saved."`, `"Report generated."`).
- **Landing showcase**: Stage 3B of `/pipeline` evaluates `LandingPage.tsx`, `LandingMockups.tsx`, `locales/`, and `LandingPage.test.tsx`.

## Git & PR Notes

- Remote uses alias `github-forizi` (`forizi-tecnologia/timetowork`). Switch `gh` account (`gh auth switch --user forizi-tecnologia`) and pass `--repo forizi-tecnologia/timetowork` explicitly. If `gh pr edit` hits GitHub Projects GraphQL deprecation, use `gh api -X PATCH repos/forizi-tecnologia/timetowork/pulls/<number>`.
