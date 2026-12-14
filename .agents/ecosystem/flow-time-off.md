# flow-time-off

Business rules for registering and validating additional breaks or time off during a workday (`TimeOffEntry`).

## Purpose

Users can record mid-day interruptions (appointments, personal errands, unexpected breaks) on a `WorkSession`. Time off reduces actual worked minutes and pushes the expected finishing time forward accordingly.

## Validation Rules

Every `TimeOffEntry` (`startTime`, `endTime`, optional `reason`) belongs to a `WorkSession` and must satisfy all rules before saving:

1. **Valid interval**: `startTime < endTime` (both required).
2. **Reason length**: Optional `reason` cannot exceed **100 characters** (`TIME_OFF_REASON_MAX_LENGTH = 100`).
2. **After Start**: If `WorkSession.startTime` is registered, `entry.startTime >= WorkSession.startTime` (or strictly after `Start`). If `WorkSession.startTime` is not registered, time off cannot be added until `Start` exists.
3. **Before End**: If `WorkSession.endTime` is registered, `entry.endTime <= WorkSession.endTime`.
4. **Morning vs Afternoon vs Lunch boundary**:
   - Time off cannot overlap `[lunchTime, returnTime]` when lunch/return are registered.
   - If `lunchTime` is registered and the time off starts before `lunchTime` (morning period), `entry.endTime <= lunchTime`.
   - If `returnTime` is registered and the time off ends after `lunchTime`, `entry.startTime >= returnTime` (afternoon period).
   - If `lunchTime` is registered without `returnTime` yet, afternoon entries cannot be placed ambiguously inside an open lunch; morning entries must finish `<= lunchTime`.
5. **No overlaps with other time off**: For every other `TimeOffEntry` on the same `WorkSession`, intervals must not overlap (`new.startTime < existing.endTime && new.endTime > existing.startTime` is rejected).

## Impact on Working Time & Expected Finish

- `morningTimeOffMinutes`: sum of durations of time off entries occurring before `lunchTime` (or before lunch start).
- `afternoonTimeOffMinutes`: sum of durations of time off entries occurring after `returnTime`.
- `totalTimeOffMinutes`: sum of all `TimeOffEntry` durations (`endTime - startTime`).
- Subtracted from gross worked span when calculating actual working hours; added to expected finishing time (`expectedEnd = start + expectedDailyMinutes + effectiveLunchMinutes + totalTimeOffMinutes`).

## Feedback Messages

- Success: `"Time off saved."`
- Validation examples: `"Time off start time must be earlier than end time."`, `"Time off must occur after work start time."`, `"Time off cannot overlap with lunch break."`, `"Time off overlaps with an existing time off entry."`

## Snack Break Delay Deductions & Audit Logging

- **Excess-Only Automatic Deduction**:
  - Stopping a `SnackBreakEntry` within `snackBreakMinutes` (`elapsedMs <= snackBreakMinutes * 60_000`) records only the snack break — no `TimeOffEntry` is generated and `workedMinutes` / `expectedFinish` remain unaffected.
  - Stopping after `snackBreakMinutes` atomically creates a linked `TimeOffEntry` (`snackBreakEntryId` unique FK, `onDelete: SetNull`) covering **only the excess** (`startTime + allowanceMs` to `delayStart + ceil(excessMinutes) * 60_000`, minimum `1` minute, bounded to period limits and the next `TimeOffEntry` so rounded end times never cross `lunchTime`, `endTime`, or an existing entry), with default reason `"Snack break delay"` (localized in UI as `"Atraso no lanche"`).
- **Manual Override, Edit & Delete**:
  - Updating a snack break via `PATCH /api/snack-breaks/:id` automatically recalculates, creates, updates, or removes its linked `TimeOffEntry` based on the revised duration vs `snackBreakMinutes`.
  - Users can also edit or delete the generated `TimeOffEntry` directly via `/api/time-off/:id` (or delete the entire snack break via `DELETE /api/snack-breaks/:id`, which removes both).
- **Audit Trail (`AuditLog`)**:
  - Updating (`UPDATE`) or deleting (`DELETE`) any `SnackBreakEntry`, modifying/deleting a snack-linked `TimeOffEntry` (`snackBreakEntryId !== null`), or cascading deletions via `clearEventCascade` persists sanitized `beforeData` and `afterData` JSON snapshots in `AuditLog` scoped by `userId` within the same database transaction (`ITransactionManager`).
