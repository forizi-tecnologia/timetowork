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
| `Input` | `Input.tsx` | Text, email, password, time, date inputs with label, `*` required indicator, and field error |
| `Select` | `Select.tsx` | Dropdown selection with label, `*` required indicator, and field error |
| `Card` | `Card.tsx` | Structured surface containers (`CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`) |
| `Modal` | `Modal.tsx` | Accessible dialogs with Escape handling, backdrop control, and focus management |
| `ConfirmDialog` | `ConfirmDialog.tsx` | Destructive/important action confirmation built on `Modal` |
| `LoadingSpinner` | `LoadingSpinner.tsx` | Inline or button spinner |
| `LoadingOverlay` | `LoadingOverlay.tsx` | Full-page blocking overlay with spinner and contextual message |
| `NotificationContainer` | `NotificationContainer.tsx` | Accessible toast notifications (`success`, `error`, `warning`, `info`) |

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

- NEVER use generic success messages (`"Saved successfully."`, `"Operation completed successfully."`, `"Updated successfully."`).
- Always reference the specific entity or action:
  - `"Work schedule saved."`
  - `"Time entry saved."`
  - `"Time off saved."`
  - `"Report generated."`
  - `"Work session updated."`
- Error notifications must clearly state what failed and why when available.
