---
trigger: model_decision
description: "Standards for TimeToWork reusable UI components, loading overlays, form validation, and user feedback messages."
---

# UI Components & Feedback Standards

Apply these rules whenever creating or updating UI components, forms, dialogs, loading indicators, or notifications in `frontend/src/`.

## Reusable Component Library (`src/components/ui/`)

Always use the shared primitives instead of raw HTML elements or ad-hoc wrappers:

| Primitive | File | Use for |
|---|---|---|
| `Button` | `Button.tsx` | Primary, secondary, danger, ghost actions (`loading`, `disabled`, prevents double submit) |
| `Input` | `Input.tsx` | Text, number, date inputs with label, `*` required indicator, and field error |
| `EmailInput` | `EmailInput.tsx` | Email fields with built-in required/format/254-char rules and localized error feedback |
| `PasswordInput` | `PasswordInput.tsx` | Password fields with show/hide toggle, label, `*` indicator, and field error |
| `Select` | `Select.tsx` | Dropdown selection with label, `*` required indicator, and field error |
| `TimeInput` | `TimeInput.tsx` | Dual-mode (`24h`/`12h`) masked time inputs |
| `DatePicker` | `DatePicker.tsx` | Custom calendar popover (`DD/MM/YYYY`, month switcher, `Today` shortcut, non-working day styling) |
| `Card` | `Card.tsx` | Structured surface containers (`CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`) |
| `Modal` | `Modal.tsx` | Accessible dialogs with Escape handling, backdrop control, and focus management |
| `ConfirmDialog` | `ConfirmDialog.tsx` | Destructive/important action confirmation built on `Modal` |
| `LoadingSpinner` | `LoadingSpinner.tsx` | Inline or button spinner |
| `LoadingOverlay` | `LoadingOverlay.tsx` | Full-page blocking overlay with spinner and contextual message |
| `NotificationContainer` | `NotificationContainer.tsx` | Accessible toast notifications (`success`, `error`, `warning`, `info`) |
| `LanguageToggle` | `LanguageToggle.tsx` | Accessible `PT-BR` / `EN-US` locale switcher |

All design system components, tokens, and standards are documented in Storybook at `/ui` (`frontend/.storybook/`, `frontend/src/**/*.stories.tsx`, `frontend/src/stories/Introduction.mdx`). Keep Storybook stories updated whenever UI primitives change.

## Loading Behavior

- Show `LoadingOverlay` via `useLoading().showLoading(message)` ONLY for operations that take noticeable time (fetching sessions, generating reports, saving schedules).
- Contextual messages must describe the active operation:
  - `"Loading work sessions..."`
  - `"Generating the report..."`
  - `"Saving your work schedule..."`
  - `"Loading dashboard..."`
- Never display `LoadingOverlay` for instant/synchronous UI updates (toggling panels, local filter changes).
- Disable action buttons during submission (`loading={submitting}`) to prevent duplicate requests.

## Form Validation & Mandatory Fields

- Every required input must pass `required` so it visibly shows the mandatory marker (`*`) and exposes `aria-required="true"`.
- Validation error messages must explain what the user must fix:
  - `"Lunch time is required."`
  - `"Return time is required."`
  - `"End time is required."`
  - `"Lunch duration must be at least 1 hour."`
  - `"Start time must be earlier than lunch time."`

## Feedback Messages (Notifications)

- NEVER use generic success messages (`"Saved."`, `"Updated."`) and NEVER include the phrases `"successfully"` or `"com sucesso"` in any success message — green status styling and confirmation icons already communicate success.
- Always reference the specific entity or action:
  - `"Work schedule saved."` / `"Jornada de trabalho salva."`
  - `"Time entry saved."` / `"Registro de ponto salvo."`
  - `"Time off saved."` / `"Ausência salva."`
  - `"Report generated."` / `"Relatório gerado."`
  - `"Work session updated."` / `"Sessão de trabalho atualizada."`
- Error notifications must clearly state what failed and why when available.
