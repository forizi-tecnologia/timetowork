# flow-work-schedule

Work schedule configuration and expected finishing time calculation rules.

## Configuration Fields (`WorkSchedule`)

- `timezone`: IANA timezone identifier selected from supported non-editable timezone list (e.g., `"America/Sao_Paulo"`).
- `workingDays`: Array of ISO weekday numbers (`1 = Monday ... 7 = Sunday`, default `[1, 2, 3, 4, 5]`; UI displays week starting on Sunday).
- `scheduleType`: `SPLIT` with lunch break window (`CONTINUOUS` remains supported in schema/API for future use).
- `expectedStartTime`: `HH:mm` (default `"09:00"`).
- `expectedLunchStart`: `HH:mm` (default `"13:00"`).
- `expectedLunchEnd`: `HH:mm` (default `"14:00"`).
- `expectedEndTime`: `HH:mm` (default `"18:00"`).
- `expectedDailyMinutes`: Target working minutes per working day (`60–999`, default `480` for 8h; derived automatically in `SchedulePage` from `(expectedLunchStart - expectedStartTime) + (expectedEndTime - expectedLunchEnd)`).
- `minLunchMinutes`: Minimum allowed lunch break duration in minutes (`0–999`, default `60`).
- `snackBreakMode`: Snack break period mode (`TWO_PERIODS` or `SINGLE_PERIOD`, default `TWO_PERIODS`).
- `snackBreakMinutes`: Snack break allowance in minutes (`0–120`, default `15`).
- `minOvertimeMinutes`: Minimum daily extra minutes required before overtime counts (`0–100`, tolerance threshold; default `12`).
- `minOwedMinutes`: Minimum daily deficit minutes required before owed time counts (`0–100`, tolerance threshold; default `12`).

## Expected Finishing Time Formula

Expected finishing time is calculated once the first three events (`startTime`, `lunchTime`, and `returnTime`) are registered and `endTime` is still empty:

1. **Lunch duration (`effectiveLunchMinutes`)**:
   - `max(minLunchMinutes, returnTime - lunchTime)`.
2. **Time off (`totalTimeOffMinutes`)**:
   - Sum of `(entry.endTime - entry.startTime)` for all `TimeOffEntry` records on the session.
3. **Expected Finish Time**:
   ```
   expectedFinishTime = startTime + expectedDailyMinutes + effectiveLunchMinutes + totalTimeOffMinutes
   ```
   - Returns `null` (`--:--`) before `startTime`, `lunchTime`, and `returnTime` are all set, or once `endTime` is registered.
4. **Delay / Delta vs Scheduled End**:
   - Comparing `expectedFinishTime` to the scheduled end timestamp for `workDate` in `timezone` directly answers: *"How many minutes later (or earlier) will I finish today?"*

## Feedback Messages

- Success: `"Work schedule saved."`
