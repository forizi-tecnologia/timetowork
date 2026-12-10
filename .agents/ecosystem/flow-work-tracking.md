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
5. Editing any field re-validates against all existing fields in the `WorkSession` and all existing `TimeOffEntry` records for that session.

## Example Validation Error Messages

- `"Lunch time is required."`
- `"Return time is required."`
- `"End time is required."`
- `"Start time must be earlier than lunch time."`
- `"Lunch duration must be at least 1 hour."` (or configured `minLunchMinutes` value)
- `"Return time must be earlier than end time."`

## One-Click & Manual Workflows

- **One-click tracking**: Registers the next pending event (`Start -> Lunch -> Return -> End`) with the current timestamp (rounded or exact per backend clock), subject to all chronological and minimum lunch rules.
- **Manual entry / edit**: Allows setting or correcting any timestamp for a workday; validates all chronological constraints and time-off boundaries before persisting.
- **Localization & Error Codes**: All UI labels, validation messages, and backend `SESSION_*` error codes render in `en-US` and `pt-BR` via `I18nContext`.
- **Feedback**: `"Time entry saved."` / `"Work session updated."` (and localized equivalents in `pt-BR`).
