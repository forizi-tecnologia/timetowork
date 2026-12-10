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
- `LanguageToggle`: Accessible `PT-BR` / `EN-US` locale toggle connected to `I18nContext`.
- `PasswordInput`: Accessible password input with show/hide eye toggle, `required` indicator, `error`, `helperText`, and pass-through `autoComplete`.

## Internationalization (`frontend/src/locales/`, `I18nContext`)

- `TranslationSchema` (`src/locales/types.ts`) enforces 100% key parity between `en-US` (`src/locales/en-US.ts`) and `pt-BR` (`src/locales/pt-BR.ts`).
- `I18nProvider` (`src/contexts/I18nContext.tsx`, `src/hooks/useI18n.ts`) resolves initial locale from `localStorage` (`ttw_locale`) or `navigator.languages` / `navigator.language` (`pt*` -> `'pt-BR'`, else `'en-US'`), syncs `document.documentElement.lang`, and exposes `translateApiError(error, fallback)` with `{param}` interpolation.

## Rules

- Do not render `LoadingOverlay` for synchronous/instant interactions.
- Always show entity-specific feedback messages (`"Work schedule saved."`, `"Time entry saved."`, `"Time off saved."`, `"Report generated."`, `"Work session updated."`) — never generic `"Saved successfully."`.
- All mandatory inputs clearly indicate they are required and render specific validation messages.
