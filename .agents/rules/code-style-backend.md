---
trigger: always_on
description: "Mandatory coding style and architecture rules for TimeToWork Backend (Node.js 26 + Express + TypeScript + Prisma + PostgreSQL 17)."
---

# Code Style — Backend (Node.js 26 + Express + TypeScript + Prisma)

Mandatory rules for `backend/src/`.

## Forbidden

- NEVER return raw Prisma model objects directly from controllers when sensitive fields exist (`passwordHash`, internal tokens) — always map through explicit DTO serializer functions (`toUserDto`, `toWorkSessionDto`).
- NEVER place business logic or validation rules in route definitions or controllers — controllers only parse HTTP input, delegate to services, and format HTTP responses.
- NEVER bypass the repository layer by importing `prisma` inside controllers or routes.
- NEVER use `any` or non-null assertions (`!`) on unvalidated external input.
- NEVER swallow exceptions silently (`catch {}` without logging or rethrowing).
- NEVER write raw SQL string concatenation/interpolation — use Prisma query builder or parameterized `$queryRaw` tagged templates only when strictly necessary.
- NEVER create or edit database migrations manually — always generate via `npx prisma migrate dev --name <name>`.
- NEVER use `console.log` for application logging in production paths — use the structured logger utility.
- NEVER use `var`, floating Promises without `await`, or `TODO` placeholders.

## Architecture Layers

```
Router  ->  Controller  ->  Service  ->  Repository  ->  Prisma Client (PostgreSQL 17)
```

- **Router (`*.routes.ts`)**: Defines Express routes and attaches validation/auth middlewares.
- **Controller (`*.controller.ts`)**: Extracts `req.userId` (from auth middleware), params, query, and validated body; calls the service; returns status codes (`200`, `201`, `204`) and DTOs.
- **Service (`*.service.ts`)**: Enforces all business rules (chronological order, minimum lunch duration, time-off non-overlap, schedule math), verifies `userId` ownership, and maps entities to DTOs.
- **Repository (`*.repository.ts`)**: Encapsulates Prisma queries only. No business rules or HTTP concepts.

## Multi-User Isolation (`userId` Ownership)

- Every user-owned resource (`WorkSchedule`, `WorkSession`, `TimeOffEntry`, `SnackBreakEntry`, `AuditLog`, `Session`) MUST be scoped by `userId` (including repository `updateMany`/`deleteMany` predicates — avoid bare `{ id }` mutations).
- `userId` is ALWAYS taken from the verified session (`req.userId`), NEVER trusted from request body, query params, or URL params.
- Accessing or modifying another user's resource MUST throw `NotFoundError` (do not leak existence across users with `403`).

## Error Handling & Validation

- Use typed domain errors extending `AppError` (`src/shared/errors/AppError.ts`):
  - `ValidationError` -> HTTP `400`
  - `UnauthorizedError` -> HTTP `401`
  - `NotFoundError` -> HTTP `404`
  - `ConflictError` -> HTTP `409`
- Validation and error messages must be clear, specific, and actionable (e.g., `"Lunch duration must be at least 60 minutes."`, `"Start time must be earlier than lunch time."`).
- Validate all external inputs at module boundaries (e.g., `zod` schemas or explicit typed validators) before calling services.
- Never rely on implicit JS coercion (`Number(raw)`, `RegExp.test(raw)`) — always verify `typeof raw === 'string'` or `typeof raw === 'number' && Number.isInteger(raw)` explicitly before parsing, and enforce strict ISO-8601 format + reasonable `workDate` proximity on work event timestamps.

## Database & Prisma Conventions

- Engine: PostgreSQL 17 with Prisma ORM (`backend/prisma/schema.prisma`).
- Models in `PascalCase` (`User`, `WorkSession`, `TimeOffEntry`, `WorkSchedule`, `Session`); fields in `camelCase` in Prisma mapped cleanly (or explicit `@map` if snake_case SQL columns are chosen — stay 100% consistent).
- Always define explicit `onDelete` behavior (`Cascade` for user-owned child rows) and composite indexes matching real queries (`@@unique([userId, workDate])`, `@@index([userId, workDate])`).
- Store timestamps in UTC (`DateTime` / `TIMESTAMPTZ`) and convert/interpret against the user's configured `WorkSchedule.timezone` in domain services.
- For multi-table mutations or domain changes paired with `AuditLog` writes, wrap service execution in `ITransactionManager` (`PrismaTransactionManager` in production, `PassthroughTransactionManager` when mocked repositories are injected in unit tests) and accept optional `tx?: Prisma.TransactionClient` in repository methods so services stay testable without importing `prisma` directly.
- Avoid redundant pre-reads with relation joins when a single conditional `updateMany` suffices (e.g., `recordLastActivity`), and avoid trailing `findFirst` re-reads after `updateMany` when the caller discards the entity.

## Control Flow & TypeScript

- **Single-statement blocks without `{}`**: `if`, `else`, `for`, and `while` with a single-statement body MUST omit curly braces. Multi-statement blocks use normal `{ }`.
- **Early returns**: When a function has two paths, handle the guard/base case with an early return instead of `if (...) ... else ...`; keep nesting shallow (`<= 2` levels).
- **Vertical breathing room**: Leave a blank line before and after `if`, `for`, and `while` blocks when surrounded by other statements for readability.
- **No magic strings or numbers**: Extract domain constants (e.g., `DEFAULT_MIN_LUNCH_MINUTES = 60`) and use lookup objects (`Record<...>`) instead of `if`/`else` or `switch` chains.
- Prefer `async`/`await` everywhere.
- Keep `app.ts` decoupled from `server.ts` so Supertest / Jest can test Express routes without binding a network port.
