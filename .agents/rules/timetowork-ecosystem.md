---
trigger: always_on
description: "TimeToWork ecosystem map: product purpose, domain-to-code mapping, and index of all .agents/ecosystem/flow-*.md documents."
---

# TimeToWork — Ecosystem Map

## Project Purpose

Web/PWA application for **personal working-hours tracking** (multi-user ready via strict `userId` ownership). Users register daily work tracking events (`Start`, `Lunch`, `Return`, `End`) with one click or manual entry, log additional time off, configure continuous or split work schedules, see their expected finishing time in real time, and review morning/lunch/afternoon/total/variance reports.

## Domain Map

| Domain | Scope | Backend (`backend/src/modules/`) | Frontend (`frontend/src/`) |
|---|---|---|---|
| **Health & Foundation** | Platform | `health/` (`GET /api/health`), `shared/` | `components/ui/`, `components/layout/AppShell.tsx`, `locales/`, `contexts/I18nContext.tsx`, `services/healthService.ts` |
| **Work Tracking** | Core | `sessions/` (WorkSession CRUD, one-click punch, chronological validation, smart auto-end), `snack-breaks/` (SnackBreakEntry start/stop/edit/delete, period allowance) | `pages/DashboardPage.tsx`, `components/work/{AutoEndBanner,LiveTimerCard,WorkTimelineCard,DailySummaryCard,SnackBreakModal}.tsx`, `services/sessionService.ts` |
| **Additional Time Off** | Core | `time-off/` (TimeOffEntry CRUD, overlap & period validation, snack-delay linkage), `audit/` (`AuditLog` repository) | `components/work/{TimeOffBar,SnackBreakModal}.tsx`, `services/sessionService.ts` |
| **Work Schedule** | Core | `schedules/` (WorkSchedule config, continuous/split, min lunch duration, expected finish) | `pages/SchedulePage.tsx`, `services/scheduleService.ts` |
| **Reports** | Core | `reports/` (Morning, lunch, afternoon, total, expected vs actual difference) | `pages/ReportsPage.tsx`, `services/reportService.ts`, `utils/htmlReportGenerator.ts` |
| **Authentication** | Platform | `auth/` (Email/password, bcryptjs, HttpOnly session cookie, password reset, `requireAuth`, `requireAdmin`, rate limiting), `shared/email/` (`SmtpEmailSender`) | `pages/auth/`, `contexts/AuthContext.tsx`, `router/` |
| **Admin & Error Logs** | Platform | `admin/` (`rules = 1` user management, `ErrorLog` automatic exception persistence & query API) | `pages/AdminPage.tsx`, `components/admin/`, `services/adminService.ts`, `utils/errorLogExport.ts`, `router/AdminRoute.tsx` |
| **Public Landing & Legal** | Marketing | — | `pages/LandingPage.tsx`, `components/landing/`, `pages/legal/` |

## Documentation Index — Read Before Modifying

Whenever a task touches one of the areas below, **read the corresponding document before exploring or editing source files**:

| When working on / Area | Read this file |
|---|---|
| Work tracking (`Start`, `Lunch`, `Return`, `End`), chronological rules, min lunch duration, partial workdays | `.agents/ecosystem/flow-work-tracking.md` |
| Additional time off, period rules, overlap detection, working time deductions | `.agents/ecosystem/flow-time-off.md` |
| Work schedule configuration (timezone, continuous/split, working days, expected finish calculation) | `.agents/ecosystem/flow-work-schedule.md` |
| Daily & period reports (morning, lunch, afternoon, total, variance calculation) | `.agents/ecosystem/flow-reports.md` |
| Authentication, password hashing, session management, user isolation, protected routes | `.agents/ecosystem/flow-auth-and-users.md` |
| Admin user management (`rules = 1`), `ErrorLog` persistence, and error log querying | `.agents/ecosystem/flow-admin.md` |
| Reusable UI components, loading overlay, form validation, entity-specific feedback | `.agents/ecosystem/flow-ui-system.md` |
| UI component implementation standards (modals, buttons, inputs, notifications, loading) | `.agents/rules/ui-components.md` |

## Mandatory Maintenance

- Keep this map and `.agents/ecosystem/flow-*.md` synchronized with actual code.
- When implementing a new complex feature or changing business rules, update the affected `flow-*.md` and add any new flow to the index table above.
