---
name: testing
description: Testing best practices for TimeToWork — Frontend (Vitest + React Testing Library) and Backend (Jest + ts-jest + Supertest). Use when creating or updating tests.
---

# Testing — TimeToWork

Philosophy: test business rules, user-visible behavior, and API contracts — never test framework internals or static props.

## Frontend (Vitest + React Testing Library)

### What to Test
- **Always test**: Reusable UI component behavior (disabled/loading state preventing double submit, modal Escape/close, confirm dialog actions, form error display, accessibility attributes), pure time/validation utilities, and service/hook integrations.
- **Avoid testing**: Tailwind class names as implementation details, React internal rendering mechanics, or static markup without behavior.

### Conventions
- Location: `__tests__/<Name>.test.tsx` or `*.spec.ts` alongside source modules.
- Naming: `describe('<Unit>', () => { it('should <expected behavior> when <context>', ...) })`.
- Queries: Prefer `getByRole`, `getByLabelText`, `getByText` (Testing Library accessibility-first queries).
- Assertions: Explicit `.toBe(true)` / `.toBe(false)` for booleans, `.toBeInTheDocument()`, `.toHaveBeenCalledTimes(...)`.

### Commands
```bash
npm --prefix frontend test        # single run (vitest run)
npm --prefix frontend run test:watch
```

## Backend (Jest + ts-jest + Supertest)

### What to Test
- **Always test**: Chronological validation (`Start < Lunch < Return < End`), configurable minimum lunch break, partial workday calculations, time-off boundary/overlap rules, expected finishing time calculations, `userId` isolation (`NotFoundError` for other users), and HTTP route/error mapping via Supertest.
- **Mocking**: Mock repository interfaces in unit tests for services; test Express routes via `createApp()` + Supertest without binding a network port.

### Conventions
- Location: `backend/src/**/__tests__/*.test.ts` or `backend/tests/**/*.test.ts`.
- Naming: `describe('<ServiceOrRoute>', () => { it('should <behavior> when <condition>', ...) })`.

### Commands
```bash
npm --prefix backend test
```
