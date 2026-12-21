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
6. **Minute-Truncated Precision (`toEpochMinutes` / `diffEpochMinutes` / `diffEpochMinutesFromIso`)**:
   - Backend duration calculations (`ReportsService` and `WorkSessionService.getMonthlyBalance`) truncate each timestamp to whole epoch minutes (`Math.floor(timestampMs / 60_000)`) before subtracting, keeping daily/monthly metrics aligned with displayed `HH:MM` timestamps and frontend `calculateDailySummary`.
   - Frontend `ReportsPage` and `htmlReportGenerator` reuse `diffEpochMinutesFromIso` (`frontend/src/utils/reportFormatting.ts`, strict ISO-8601 with offset) to compute `TimeOff` durations identically to the backend, including cross-midnight intervals.

## Period / Summary Reports & Monthly Balance

- **Monthly Balance (`GET /api/sessions/balance?month=YYYY-MM`)**:
  - Aggregates all completed `WorkSession` records (`startTime` and `endTime` both present) within the selected calendar month (`YYYY-MM-01` through month end).
  - Calculates `totalWorkedMinutes` (subtracting lunch and `TimeOffEntry` durations) vs `totalExpectedMinutes` (`expectedDailyMinutes` on scheduled `workingDays`, `0` on non-working days).
  - Applies per-day tolerance thresholds from `WorkSchedule` (`minOvertimeMinutes` and `minOwedMinutes`, defaulting to `12`): daily differences within tolerance count as `0`; differences exceeding the threshold count in full.
  - Returns `month`, `completedDays`, `netMinutes`, `extraMinutes` (hours to receive when `netMinutes > 0`), and `owedMinutes` (hours owed / deficit when `netMinutes < 0`).
- **Monthly Report (`GET /api/reports/monthly?month=YYYY-MM`)**:
  - Aggregates all recorded `WorkSession` records (both completed and partial) within the selected calendar month (`YYYY-MM-01` through month end) scoped by `req.userId`.
  - Computes per-day metrics (`morningMinutes`, `lunchMinutes`, `afternoonMinutes`, `timeOffMinutes`, `workedMinutes`, `expectedMinutes`, `varianceMinutes`, `extraMinutes`, `owedMinutes`, `completed`, `isWorkingDay`) and monthly `summary` totals alongside the active `WorkSchedule` settings (with defaults when unconfigured).
- **Standalone HTML Export (`htmlReportGenerator.ts`)**:
  - Generates a self-contained `.html` file (`timetowork-report-YYYY-MM.html`) with inline CSS and vanilla JS (theme toggle, print/PDF styles, search & status filters, sortable table, daily worked-vs-expected chart, expandable day details) with full HTML/JSON escaping against XSS.
- **Monthly Report (`GET /api/reports/monthly?month=YYYY-MM`)**:
  - Returns `MonthlyReportDto` (`month`, `schedule`, `summary`, `days`) for the authenticated user (`req.userId`).
  - `summary` aggregates `completedDays`, `recordedDays` (all sessions), and completed-day totals (`totalMorningMinutes`, `totalLunchMinutes`, `totalAfternoonMinutes`, `totalTimeOffMinutes`, `totalWorkedMinutes`, `totalExpectedMinutes`, `netMinutes`, `extraMinutes`, and `owedMinutes`). Partial days remain visible individually in `days` without skewing monthly totals.
  - `days` lists each recorded day in chronological order with formatted metrics (`morningMinutes`, `lunchMinutes`, `afternoonMinutes`, `timeOffMinutes`, `workedMinutes`, `expectedMinutes`, `varianceMinutes`, `extraMinutes`, `owedMinutes`, `completed`, `isWorkingDay`, `notes`, `timeOffs`).
- **Frontend Monthly Reports & Pure HTML Report Generator**:
  - `frontend/src/services/reportService.ts` fetches `GET /api/reports/monthly?month=YYYY-MM`.
  - `frontend/src/pages/ReportsPage.tsx` provides month navigation, summary KPI cards, responsive daily breakdown table with totals row and expandable notes/time-off details, and empty state linking to `/tracking`.
  - `frontend/src/utils/htmlReportGenerator.ts` builds a self-contained HTML5 + CSS3 + vanilla JS downloadable report (`generateMonthlyHtmlReport`, `downloadHtmlReport`) with XSS-escaped HTML/JSON, light/dark theme toggle, `@media print` styling, search/status filters, sortable columns, interactive daily worked-vs-expected bar chart, and expandable day details.

## Feedback Messages

- Success (when user explicitly generates/exports a report): `"Report generated."` / `"Relatório gerado."`
