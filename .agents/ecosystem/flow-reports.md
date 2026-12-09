# flow-reports

Daily and period work-time report calculations.

## Required Daily Report Metrics

For a given `WorkSession` and `WorkSchedule`:

1. **Morning Working Time (`morningMinutes`)**:
   - `(lunchTime - startTime) - morningTimeOffMinutes` (when `startTime` and `lunchTime` exist; if workday is in progress without `lunchTime`, can compute live elapsed time up to `now` when viewing today's live summary).
2. **Lunch Break Duration (`lunchMinutes`)**:
   - `returnTime - lunchTime` (when both `lunchTime` and `returnTime` are registered).
3. **Afternoon Working Time (`afternoonMinutes`)**:
   - `(endTime - returnTime) - afternoonTimeOffMinutes` (when `returnTime` and `endTime` exist).
4. **Total Working Time (`totalWorkedMinutes`)**:
   - `morningMinutes + afternoonMinutes` (or for continuous work without lunch: `(endTime - startTime) - totalTimeOffMinutes`).
5. **Expected vs Actual Difference (`varianceMinutes`)**:
   - `totalWorkedMinutes - expectedDailyMinutes`
   - Positive (`+N min`) indicates overtime; negative (`-N min`) indicates remaining/deficit time.

## Period / Summary Reports & Running Balance

- **Cumulative Balance (`GET /api/sessions/balance?until=YYYY-MM-DD`)**:
  - Aggregates all completed `WorkSession` records (`startTime` and `endTime` both present) with `workDate <= untilDate`.
  - Calculates `totalWorkedMinutes` (subtracting lunch and `TimeOffEntry` durations) vs `totalExpectedMinutes` (`expectedDailyMinutes` on scheduled `workingDays`, `0` on non-working days).
  - Returns `netMinutes`, `extraMinutes` (hours to receive when `netMinutes > 0`), and `owedMinutes` (hours owed / deficit when `netMinutes < 0`).
- **Period Reports**:
  - Aggregate daily metrics across a date range (`from`, `to`) scoped by `userId`.

## Feedback Messages

- Success (when user explicitly generates/exports a report): `"Report generated."`
