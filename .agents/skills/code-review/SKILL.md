---
name: code-review
description: Code review checklist for TimeToWork (React 19 + TypeScript + Tailwind frontend and Node.js 26 + Express + TypeScript + Prisma + PostgreSQL 17 backend). Use after implementing a feature or reviewing a PR.
---

# Code Review — TimeToWork

Checklist for reviewing changes. `CRITICAL` blocks delivery | `WARNING` is a recommended improvement.

## Backend (Node.js 26 + Express + Prisma)

### Routes & Controllers
- [ ] Zero business logic in routes or controllers? (`CRITICAL`)
- [ ] Protected routes enforce auth middleware and read `req.userId` exclusively? (`CRITICAL`)
- [ ] Domain errors mapped cleanly to HTTP status codes via centralized error middleware? (`CRITICAL`)
- [ ] Request bodies/params validated at boundary? (`CRITICAL`)

### Services & Domain Rules
- [ ] All chronological, minimum lunch, time-off overlap, and schedule math centralized in services/domain utils? (`CRITICAL`)
- [ ] Strict `userId` ownership checked on read/update/delete, throwing `NotFoundError` across users? (`CRITICAL`)
- [ ] Explicit DTO serializers used (never returning `passwordHash` or internal tokens)? (`CRITICAL`)
- [ ] Exceptions never silently swallowed? (`CRITICAL`)

### Repositories & Prisma
- [ ] Prisma Client only accessed inside repositories (`*.repository.ts`)? (`CRITICAL`)
- [ ] Schema changes applied via `prisma migrate dev`, never manual migration edits? (`CRITICAL`)
- [ ] Multi-write operations wrapped in `prisma.$transaction` when atomicity matters? (`WARNING`)

## Frontend (React 19 + TypeScript + Tailwind)

### Architecture & TypeScript
- [ ] Strict typing without `any` or `var`? (`CRITICAL`)
- [ ] No `.then().catch()` chains — `async`/`await` with `try`/`catch`/`finally`? (`CRITICAL`)
- [ ] HTTP calls routed through `src/services/*` (never direct Axios in components)? (`CRITICAL`)
- [ ] No `console.log` or dead code? (`CRITICAL`)

### Reusable UI, Loading & Feedback
- [ ] Reuses `src/components/ui/` primitives instead of duplicating buttons, inputs, modals, or dialogs? (`CRITICAL`)
- [ ] No generic success messages (`"Saved successfully."`, `"Updated successfully."`)? (`CRITICAL`)
- [ ] Required inputs mark mandatory status and show specific validation messages? (`WARNING`)
- [ ] Loading overlay only used for noticeable async operations; buttons disabled while submitting? (`WARNING`)

## Specialist Reviews

- Diff touches `backend/prisma/`, repositories, or complex queries -> invoke `dba` subagent (read-only).
- Diff touches auth, sessions, cookies, password hashing, `userId` checks, CORS/headers, or `dangerouslySetInnerHTML` -> invoke `security-reviewer` subagent (read-only).
