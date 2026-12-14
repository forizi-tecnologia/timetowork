---
name: pipeline
description: Branch closing workflow — diff against main, unit tests, code review + specialist audits (dba & security-reviewer), fixes + ecosystem doc sync + atomic commits, and PR creation. Use when the user asks to run "/pipeline" or prepare a PR.
---

# Pipeline

Structured 5-stage workflow to finalize a feature or fix branch cleanly.

## Git Golden Rule

- Only **Stage 4** creates commits. Stages 1–3 are read-only with respect to Git history.
- Never commit `.env`, secrets, or push directly to `main`.

## Stage 1 — Diff vs Base

- Check `git fetch` and `git diff origin/main...HEAD` + `git status`.
- Categorize changed files across `frontend/`, `backend/`, `prisma/`, and `.agents/`.

## Stage 2 — Unit & Integration Tests

- Consult skill `testing`.
- Ensure new/changed business rules and UI behaviors are covered by tests.
- Run `pnpm --dir frontend test` and `pnpm --dir backend test`.

## Stage 3 — Code Review, Specialist Audits & Ecosystem Sync

- Consult skill `code-review` + `code-style-frontend` + `code-style-backend`.
- Invoke `security-reviewer` (read-only) when changes touch backend routes/auth/sessions/security config or frontend auth/storage/URLs.
- Invoke `dba` (read-only) when changes touch `backend/prisma/`, repositories, or database queries.
- Run both specialists in parallel when both apply.
- Verify `.agents/ecosystem/flow-*.md` and `.agents/rules/timetowork-ecosystem.md` match the actual code.
- Evaluate whether UI/layout/feature changes affect the public showcase (`frontend/src/pages/LandingPage.tsx`, `frontend/src/components/landing/LandingMockups.tsx`, `frontend/src/locales/` landing copy, and `LandingPage.test.tsx`); update them whenever new user-facing layouts or core capabilities are introduced.
- Run builds: `pnpm --dir frontend run build && pnpm --dir frontend run lint` and `pnpm --dir backend run build`.

## Stage 4 — Remediate, Sync Docs & Commit

- Resolve all `CRITICAL` findings and reasonable `WARNING` items.
- Apply any pending `.agents/ecosystem/flow-*.md` updates.
- Re-run build, lint, and tests until completely green.
- Stage specific files and create atomic commits.

## Stage 5 — Open Pull Request

- Push feature branch and open PR targeting `main` with Summary, Changes, Testing, and Notes sections.
- Environment notes:
  - PostgreSQL runs in the local Docker container (`timetowork-db` on `localhost:5432`) even when `pg_isready` is absent on the host — check `docker ps` / `prisma migrate status` before assuming `prisma migrate dev` is unavailable.
  - When multiple `gh` accounts are authenticated, use `GH_TOKEN="$(gh auth token --user forizi-tecnologia)"` for PR commands on `forizi-tecnologia/timetowork`. If `gh pr edit` fails due to GitHub Projects (classic) GraphQL deprecation, update PR fields via `gh api -X PATCH repos/forizi-tecnologia/timetowork/pulls/<number>`.
