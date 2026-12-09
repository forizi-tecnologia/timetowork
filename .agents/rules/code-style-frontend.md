---
trigger: always_on
description: "Mandatory coding style and architecture rules for TimeToWork Frontend (React 19 + TypeScript + Tailwind CSS + Vite + Vitest)."
---

# Code Style — Frontend (React 19 + TypeScript + Tailwind CSS)

Mandatory rules for `frontend/src/`.

## Forbidden

- NEVER use `var` — always `const` or `let`.
- NEVER use `any` — type all props, state, API responses, and callbacks explicitly.
- NEVER use `.then().catch()` chains — always use `async`/`await` with `try`/`catch`/`finally`.
- NEVER leave `console.log`, `console.debug`, or `console.info` in committed code.
- NEVER call Axios directly inside UI components — route HTTP calls through `services/*`.
- NEVER duplicate reusable UI primitives (`<button>`, `<input>`, modals, confirm dialogs, loading overlays) when a component exists in `src/components/ui/`.
- NEVER trigger loading overlays for operations that complete synchronously/instantly.
- NEVER allow duplicate form or action submissions while a mutation is in flight (`disabled` / `loading` guard).
- NEVER show generic feedback messages like `"Saved successfully."`, `"Updated successfully."`, or `"Error"`.
- NEVER prefix boolean identifiers with `is`/`has` when a clean adjective/noun works (`loading`, `open`, `disabled`, `required`), except standard HTML/ARIA props or external library contracts.
- NEVER write `TODO` placeholders or incomplete code.

## Architecture Layers

```
Page / Component  ->  Context / Custom Hook  ->  Service (HTTP only)  ->  Axios (apiClient)
```

- **Components (`components/`)**: Pure presentation & interaction; receive props or consume UI contexts (`useNotification`, `useLoading`).
- **Pages (`pages/`)**: Compose domain components, hooks, and services for a route.
- **Services (`services/`)**: Pure HTTP calls using `apiClient` (`AxiosInstance`). Return typed DTOs. No UI side effects.
- **Utils (`utils/`)**: Pure TypeScript functions (time arithmetic, chronological validation, formatting) with zero React dependencies so they are trivially unit-testable.

## Component & File Conventions

```
UI Component:   src/components/ui/Button.tsx
Layout:         src/components/layout/AppShell.tsx
Page:           src/pages/DashboardPage.tsx
Context:        src/contexts/NotificationContext.tsx
Hook:           src/hooks/useWorkSession.ts
Service:        src/services/sessionService.ts
Types:          src/types/session.ts
Test:           src/components/ui/__tests__/Button.test.tsx (or *.spec.ts for utils)
```

- Functional components with explicit `interface <Name>Props`.
- Named exports for reusable UI components and hooks; consistent barrel exports in `components/ui/index.ts`.
- Keep components focused and small; extract complex JSX subtrees or repeated blocks into dedicated components.
- Lift derived values, labels, and formatting above `return (...)` so JSX remains clean and declarative.
- Use `Map` / lookup objects (`Record<Status, string>`) instead of `if`/`else` or `switch` chains for variant styles, badge colors, labels, and icons.
- Avoid magic strings and magic numbers — extract them to named `const` declarations or lookup objects.

## Control Flow, Braces & Spacing

- **Single-statement blocks without `{}`**: `if`, `else`, `for`, and `while` with a single-statement body MUST omit curly braces (`curly: multi`).
  - Short single-statement `if` / early return: `if (!item) return;`
  - Single-statement `for` / `while`: body indented on the next line.
  - Multi-statement blocks: use normal `{ }`.
- **Early returns**: When a function has two paths, handle the guard/base case with an early return instead of `if (...) ... else ...`.
- **Vertical breathing room**: Leave a blank line before and after `if`, `for`, and `while` blocks when surrounded by other statements so code stays easy to scan.

```ts
const startMinutes = toMinutes(start);

if (startMinutes === -1) return null;

let total = 0;

for (const entry of timeOffs)
  total += getEntryMinutes(entry);

return total;
```

## Async & Loading Pattern

- Wrap async operations with `try/catch/finally` and always reset `loading` state in `finally`.
- Use `useLoading()` (`showLoading(message)` / `hideLoading()`) only for noticeable async operations (e.g., `"Loading work sessions..."`, `"Saving your work schedule..."`, `"Generating the report..."`).
- Disable submit/action buttons while `loading` or `submitting` is `true` to prevent duplicate submissions.

## Validation & User Feedback

- Mark mandatory fields visually (`*`) and via `required` / `aria-required="true"`.
- Display clear, field-level validation messages explaining exactly what is needed (e.g., `"Lunch time is required."`, `"Start time must be earlier than lunch time."`).
- Notification messages must name the affected entity or action:
  - Success: `"Work schedule saved."`, `"Time entry saved."`, `"Time off saved."`, `"Report generated."`, `"Work session updated."`
  - Error: `"Unable to save work schedule."` + actionable reason.

## Tailwind CSS

- Prefer Tailwind utility classes for layout, spacing, typography, and colors.
- Support accessible focus states (`focus-visible:outline-none focus-visible:ring-2 ...`) on every interactive control.
- Avoid `!important` and inline styles unless computing dynamic measurements.
