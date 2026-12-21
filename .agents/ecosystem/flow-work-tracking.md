# flow-work-tracking

Core business rules and workflows for daily work tracking (`Start`, `Lunch`, `Return`, `End`).

## Domain Model

A `WorkSession` represents one workday for a user (`(userId, workDate)` unique):

1. `startTime` — Beginning of the workday.
2. `lunchTime` — Time when the lunch break starts.
3. `returnTime` — Time when the lunch break ends.
4. `endTime` — End of the workday.

Each field is nullable so partially completed workdays are fully supported.

## Minimum Lunch Break Configuration

- Configured per user in `WorkSchedule.minLunchMinutes`.
- Default value: **60 minutes (1 hour)**.
- Must be configurable (`>= 0`, typically `>= 30` or `>= 60` depending on user schedule; default `60`).
- Enforced whenever both `lunchTime` and `returnTime` are present.

## Chronological Validation Rules

Expected sequence:

```
Start < Lunch < Return < End
```

Validation checks applied on creation and manual editing (only comparing events that are present):

1. `startTime`: must be strictly earlier than `lunchTime`, `returnTime`, and `endTime` (whichever exist).
2. `lunchTime`: must be strictly later than `startTime` (if set) and strictly earlier than `returnTime` and `endTime` (if set).
3. `returnTime`: must be strictly later than `lunchTime` (if set) and `startTime` (if set), strictly earlier than `endTime` (if set), AND `(returnTime - lunchTime) >= minLunchMinutes`.
4. `endTime`: must be strictly later than `startTime`, `lunchTime`, and `returnTime` (whichever exist).
5. Editing any field re-validates against all existing fields in the `WorkSession`, all existing `TimeOffEntry` records, and all existing `SnackBreakEntry` records for that session (disallowing setting `endTime` while a snack break is active via `SNACK_ACTIVE_BEFORE_WORK_END`).
6. All submitted timestamps must use strict ISO-8601 format and fall within `[workDate - 2 days, workDate + 3 days)` to accommodate all IANA timezones while rejecting out-of-range dates.

## Example Validation Error Messages

- `"Lunch time is required."`
- `"Return time is required."`
- `"End time is required."`
- `"Start time must be earlier than lunch time."`
- `"Lunch duration must be at least 1 hour."` (or configured `minLunchMinutes` value)
- `"Return time must be earlier than end time."`

## One-Click & Manual Workflows

- **One-click tracking**: Registers the next pending event (`Start -> Lunch -> Return -> End`) with the current timestamp (rounded or exact per backend clock), subject to all chronological and minimum lunch rules.
- **Scheduled one-click tracking (`CalendarClock`)**: Available both in `WorkTimelineCard` (per step) and in `LiveTimerCard` (next pending step beside `Manual`) via `resolveScheduledStepTime` / `getScheduledLunchDurationMinutes` (`frontend/src/utils/timeTracking.ts`), reusing `PUT /api/sessions/:workDate`:
  - `Start` records `WorkSchedule.expectedStartTime`; `Lunch` records `WorkSchedule.expectedLunchStart`; `End` records fixed `WorkSchedule.expectedEndTime`.
  - `Return` calculates `events.lunch + max(expectedLunchEnd - expectedLunchStart, minLunchMinutes)` (falling back to `minLunchMinutes` when the lunch window is unset/invalid, returning `null` if it would cross midnight).
  - Strictly enforces chronological order (out-of-order steps and `Play` icons on non-current steps are disabled with explanatory tooltips); already-recorded steps stay visible and disabled with tooltip until cleared (`Trash2`), which re-enables the button.
- **Manual entry / edit**: Allows setting or correcting any timestamp for a workday; validates all chronological constraints and time-off boundaries before persisting.
- **Localization & Error Codes**: All UI labels, validation messages, and backend `SESSION_*` error codes render in `en-US` and `pt-BR` via `I18nContext`.
- **Feedback**: `"Time entry saved."` / `"Work session updated."` (and localized equivalents in `pt-BR`).

## Snack Break Routine (`SnackBreakEntry`)

- **Periods & Schedule Allowance**:
  - Each `WorkSession` supports period-scoped paid snack breaks (`MORNING` before `lunchTime`, `AFTERNOON` when `returnTime` is registered and `endTime` is null).
  - Controlled by `WorkSchedule.snackBreakMode` (`TWO_PERIODS`: max 1 `MORNING` + 1 `AFTERNOON`; `SINGLE_PERIOD`: max 1 per workday across either period) and `WorkSchedule.snackBreakMinutes` (default `15`, `0..120`).
  - Only one active (`endTime === null`) snack break can run at a time.
- **Persistent Countdown & Date Anchoring**: `POST /api/sessions/:workDate/snack-breaks/start` anchors timestamps to the selected `workDate` (both on frontend for non-today dates and on backend via schedule timezone) and stores `startTime` in PostgreSQL (`SnackBreakEntry`), allowing the UI countdown (`MM:SS`) to run across modal minimization and page reloads until `POST /api/sessions/:workDate/snack-breaks/:id/stop`. Manually selected non-today dashboard dates also persist across refreshes (`ttw_selected_work_date`) until returned to today.
- **Period Boundaries, Reclassification & Clearing**:
  - Snack breaks cannot start before the active period start, cannot overlap existing `TimeOffEntry` intervals, and must stay within their period bounds (`startTime..lunchTime` for `MORNING`, `returnTime..endTime` for `AFTERNOON`, raising `SNACK_AFTER_WORK_START`, `SNACK_MORNING_BEFORE_LUNCH`, `SNACK_AFTERNOON_AFTER_RETURN`, or `SNACK_BEFORE_WORK_END`).
  - Editing a snack break via `PATCH /api/snack-breaks/:id` automatically reclassifies its `period` (`MORNING` <-> `AFTERNOON`) when moved into a free period window, and opening the snack modal notifies via floating toast when the morning allowance is already used (`morning_used`).
  - Clearing `WorkSession` events cascades cleanly inside the transaction: clearing `Return` or `Lunch` clears afternoon/lunch and snack entries in affected scope (`DELETE` on `WorkSession` cascades to `SnackBreakEntry`), and `clearEventCascade` records `AuditLog` (`DELETE`) entries for removed `SnackBreakEntry` and snack-linked `TimeOffEntry` rows.

## Smart Auto-End Routine

- **Exit Activity Tracking (`POST /api/sessions/:workDate/activity`)**:
  - While a session has `startTime`, `lunchTime`, and `returnTime` registered without `endTime`, the frontend dispatches lightweight `keepalive` beacons on `pagehide` and `visibilitychange` (`hidden`, throttled at `>= 15s`) so the backend stamps `WorkSession.lastActivityAt` via a single conditional `updateMany` (`returnTime < lastActivityAt`).
  - Returning to the app on the same day keeps the workday open normally (avoiding premature day closure on mid-afternoon tab restarts).
- **Next-Day Reconciliation (`POST /api/sessions/auto-end/reconcile`)**:
  - On dashboard initialization, prior-day sessions (`workDate < today` in `WorkSchedule.timezone`) having the first 3 timestamps and `endTime === null` are completed automatically (`autoEnded = true`, `autoEndConfirmedAt = null`).
  - Uses `lastActivityAt` when present and after `returnTime`, falling back to calculated `expectedFinish`, while clamping above chronological floor bounds (`returnTime + 60s`, any `TimeOffEntry.endTime`, and any closed `SnackBreakEntry.endTime`).
- **Confirmation & Direct Editing (`POST /api/sessions/:workDate/auto-end/confirm`)**:
  - Sessions closed manually or via Quick Punch have `autoEnded = false` and never trigger next-day banners.
  - Pending auto-ended sessions render `AutoEndBanner` on the dashboard with **Confirm** (sets `autoEndConfirmedAt`, dismisses banner, refreshes balance) and **Edit** (opens a direct `Modal` for that `workDate` without switching the active calendar date or manually unlocking; saving via `PUT /api/sessions/:workDate` sets `autoEnded = false` and `autoEndConfirmedAt`).
