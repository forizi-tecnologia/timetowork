# flow-work-schedule

Work schedule configuration and expected finishing time calculation rules.

## Configuration Fields (`WorkSchedule`)

- `timezone`: IANA timezone identifier (e.g., `"America/Sao_Paulo"`).
- `workingDays`: Array of ISO weekday numbers (`1 = Monday ... 7 = Sunday`, default `[1, 2, 3, 4, 5]`).
- `scheduleType`: `CONTINUOUS` (e.g., `08:30–17:30`) or `SPLIT` (e.g., `08:30–13:00` and `14:00–17:30`).
- `expectedStartTime`: `HH:mm` (e.g., `"08:30"`).
- `expectedLunchStart`: `HH:mm | null` (required for `SPLIT`, e.g., `"13:00"`).
- `expectedLunchEnd`: `HH:mm | null` (required for `SPLIT`, e.g., `"14:00"`).
- `expectedEndTime`: `HH:mm` (e.g., `"17:30"`).
- `expectedDailyMinutes`: Target working minutes per working day (e.g., `480` for 8h, `540` for 9h continuous if no lunch deduction, or configured explicit target).
- `minLunchMinutes`: Minimum allowed lunch break duration in minutes (default `60`).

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
