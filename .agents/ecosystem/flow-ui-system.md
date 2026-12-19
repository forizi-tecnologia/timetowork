# flow-ui-system

Reusable UI component library, loading overlay, form validation, and user feedback architecture.

## Component Library (`frontend/src/components/ui/`)

All shared UI controls live in `src/components/ui/` and are exported from `src/components/ui/index.ts`:

- `Button`: Variants `primary`, `secondary`, `danger`, `ghost`; sizes `sm`, `md`, `lg`; built-in `loading` spinner and automatic `disabled` guard while loading to prevent duplicate submissions.
- `Input`: Supports `label`, `required` (visual `*` + `aria-required`), `error` (accessible `aria-invalid` + error text), `helperText`, and standard HTML input props (text, email, password, time, date).
- `Select`: Supports `label`, `required`, `options` (`{ value, label, disabled? }[]`), `placeholder`, `error`, `helperText`.
- `Card` (+ `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`): Consistent bordered/elevated surface layout.
- `Modal`: Accessible dialog (`role="dialog"`, `aria-modal="true"`, Escape to close, optional backdrop close, header/body/footer slots).
- `ConfirmDialog`: Built on `Modal` for confirming deletes or resets with `confirmLabel`, `cancelLabel`, `variant`, and `loading`.
- `LoadingSpinner`: SVG spinner component with accessible label support.
- `LoadingOverlay`: Full-page overlay rendered at root level via `LoadingContext` displaying `LoadingSpinner` + contextual message (e.g., `"Loading work sessions..."`, `"Generating the report..."`, `"Saving your work schedule..."`, `"Loading dashboard..."`).
- `NotificationContainer`: Toast stack rendered via `NotificationContext` supporting `success`, `error`, `warning`, `info`.
- `LanguageToggle`: Supports `'pill'` (public/auth headers) and `'flag-menu'` (circular country-flag dropdown in sidebar and mobile More sheet via `menuPlacement` `'bottom-start'` / `'top-end'`) connected to `I18nContext`.
- `EmailInput`: Accessible email input (`type="email"`, `inputMode="email"`) with built-in required/format/254-char validation on blur & post-blur changes, localized `pt-BR`/`en-US` messages via `useI18n()`, optional `onValidChange`, and external `error` override.
- `PasswordInput`: Accessible password input with show/hide eye toggle, `required` indicator, `error`, `helperText`, and pass-through `autoComplete`.
- `TimeInput`: Dual-mode (`24h` / `12h`) accessible time input with select-on-focus for populated segments, auto-advance to minutes on 2 hour digits, `Backspace` from cleared/empty minutes jumping back to the hour field, and defaulting empty minutes to `00` (and submitting enclosing forms) when only the hour is typed and `Enter` or minute blur occurs.
- `DatePicker`: Custom localized calendar popover (`DD/MM/YYYY` display, month/year switcher, `Today` shortcut, non-working day dimming via `workingDays`, Escape/outside-click dismissal) styled for both Dark Obsidian and Light modes.

## Workspace Shell & Domain Work Components

- `AppShell` (`src/components/layout/AppShell.tsx`): Responsive workspace shell featuring a fixed desktop sidebar (brand header, navigation links, circular flag `LanguageToggle` + theme toggle above the user profile/logout card, and `AppFooter` with `By Forizi` + `v{APP_VERSION}` on opposite ends) and a mobile brand-only header paired with a native-style fixed bottom tab bar (`Tracking`, `Schedule`, `Reports`, `Profile`, `More`) whose `More` sheet opens directly above the bar with user details, admin link (when `rules = 1`), language/theme toggles, sign out, `By Forizi`, and version.
- `LiveTimerCard` (`src/components/work/LiveTimerCard.tsx`): Circular progress ring showing live worked duration against daily target, with contextual Quick Punch + Manual entry buttons for the next pending workday step.
- `WorkTimelineCard` (`src/components/work/WorkTimelineCard.tsx`): Connected 4-step chronological timeline (`Start`, `Lunch`, `Return`, `End`) with milestone status indicators and quick record, manual edit, and cascading clear controls.
- `DailySummaryCard` & `MonthlySummaryCard` (`src/components/work/`): Live daily breakdown (`Morning`, `Lunch`, `Afternoon`, `Snack break` showing actual/in-progress snack duration and opening `SnackBreakModal` on click, `Time off`, `Worked`, `Extra`, `Owed` with active in-progress indicators) and monthly `Extra` / `Owed` totals with completed days.
- `TimeOffBar` (`src/components/work/TimeOffBar.tsx`): Compact bar housing the `"Start snack"` / live `"Snack · MM:SS"` trigger pill, quick time-off timer, expandable manual time-off entry form, and recorded interruptions list with edit/delete actions.
- `SnackBreakModal` (`src/components/work/SnackBreakModal.tsx`): Built on `Modal`, presenting a simplified layout focused on a large centered countdown (`MM:SS`) and Start/Stop controls (continuing across minimize/reload and switching to rose/danger styling when exceeded), disabled-state explanations, and inline edit + delete confirmation for recorded breaks (with floating notification warning when morning snack break is already used).
- `AutoEndBanner` (`src/components/work/AutoEndBanner.tsx`): Fixed top dashboard notification banner shown when prior workdays were automatically closed (`autoEnded && !autoEndConfirmedAt`), offering **Confirm** and direct **Edit** (without unlocking historical dates).
- `LandingMockups` (`src/components/landing/LandingMockups.tsx`): Interactive public showcase mirroring the live progress ring, connected 4-step timeline, snack break + time off + monthly balance cards, and simplified schedule/snack rules (`24h`/`12h` toggle + `pt-BR`/`en-US`).

## PWA Auto-Update & Cache Strategy (`vite.config.ts`, `nginx.conf`, `pwaRegistration.ts`)

- `vite-plugin-pwa` uses `registerType: 'autoUpdate'` with explicit Workbox `skipWaiting: true`, `clientsClaim: true`, and `cleanupOutdatedCaches: true`.
- `src/utils/pwaRegistration.ts` (`setupPwaAutoUpdate` called in `src/main.tsx`) polls `registration.update()` periodically (`5m`) and on window focus / `visibilitychange` (`>= 30s` throttle), and reloads once on `controllerchange` when an older SW controller was already active.
- `frontend/nginx.conf` serves `/index.html`, `/sw.js`, `/registerSW.js`, `/workbox-*.js`, and `/manifest.webmanifest` with `Cache-Control: no-cache, no-store, must-revalidate`, while hashed `/assets/` are cached `immutable` (`max-age=31536000`).

## Design System Portal (`/ui` — Storybook 9)

- Storybook documentation builds into `frontend/dist/ui` during `pnpm --dir frontend run build` (`pnpm --dir frontend run build-storybook`) and runs live via `pnpm --dir frontend run storybook`.
- Served at `/ui` in Vite dev/preview (`vite.config.ts` static middleware with `/ui` -> `/ui/` redirect, excluded from Workbox PWA fallback via `navigateFallbackDenylist: [/^\/ui/, /^\/api/]`) and Nginx (`nginx.conf`).
- Includes `src/stories/Introduction.mdx` (`Design System/Overview & Standards`) documenting design tokens (`index.css`), i18n rules, component reuse standards, autocomplete rules, and the strict ban on `"com sucesso"` / `"successfully"` in success messages.
- Includes global Storybook toolbar controls for **Theme (`dark`/`light`)** and **Locale (`pt-BR`/`en-US`)** synced through `StoryRuntimeSync`.

## Internationalization (`frontend/src/locales/`, `I18nContext`)

- `TranslationSchema` (`src/locales/types.ts`) enforces 100% key parity between `en-US` (`src/locales/en-US.ts`) and `pt-BR` (`src/locales/pt-BR.ts`).
- `I18nProvider` (`src/contexts/I18nContext.tsx`, `src/hooks/useI18n.ts`) resolves initial locale from `localStorage` (`ttw_locale`) or `navigator.languages` / `navigator.language` (`pt*` -> `'pt-BR'`, else `'en-US'`), syncs `document.documentElement.lang`, and exposes `translateApiError(error, fallback)` with `{param}` interpolation.

## Rules

- Do not render `LoadingOverlay` for synchronous/instant interactions.
- Strictly prohibited: NEVER include `"successfully"` or `"com sucesso"` in any success toast, alert, or confirmation message (the green UI state already communicates success).
- Always show entity-specific feedback messages (`"Work schedule saved."`, `"Time entry saved."`, `"Time off saved."`, `"Report generated."`, `"Work session updated."`) — never generic `"Saved successfully."`.
- All mandatory inputs clearly indicate they are required and render specific validation messages. Every new UI component must add Storybook stories in `frontend/src/components/.../*.stories.tsx`.
