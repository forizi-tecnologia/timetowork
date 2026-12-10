import { ArrowLeft, Clock, Moon, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, LanguageToggle } from '@/components/ui';
import { useI18n } from '@/hooks/useI18n';
import { usePreferences, type ThemeMode } from '@/hooks/usePreferences';

export interface LegalLayoutProps {
  title: string;
  lastUpdated: string;
  backLabel: string;
  children: ReactNode;
}

const THEME_ICON: Record<ThemeMode, typeof Sun> = {
  dark: Sun,
  light: Moon,
};

function hasInternalHistory(): boolean {
  if (typeof window === 'undefined') return false;

  const state = window.history.state as { idx?: unknown } | null;

  return typeof state?.idx === 'number' && state.idx > 0;
}

export function LegalLayout({ title, lastUpdated, backLabel, children }: LegalLayoutProps) {
  const { t } = useI18n();
  const { theme, toggleTheme } = usePreferences();
  const navigate = useNavigate();

  const ThemeIcon = THEME_ICON[theme];
  const themeLabel =
    theme === 'dark' ? t.common.switchToLightTheme : t.common.switchToDarkTheme;

  function handleBack() {
    if (hasInternalHistory()) {
      navigate(-1);
      return;
    }

    navigate('/');
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-obsidian-950 dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800/80 dark:bg-obsidian-950/85">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={handleBack} aria-label={backLabel}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{backLabel}</span>
            </Button>

            <Link
              to="/"
              className="hidden items-center gap-2 rounded-lg text-sm font-semibold text-slate-700 hover:text-slate-900 sm:inline-flex dark:text-slate-300 dark:hover:text-white"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-sky-400 dark:bg-sky-500/15 dark:text-sky-400">
                <Clock className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>{t.common.appName}</span>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <LanguageToggle />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={themeLabel}
              title={themeLabel}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-slate-700 dark:bg-obsidian-800 dark:text-amber-400 dark:hover:bg-slate-700"
            >
              <ThemeIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
        <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-10 dark:border-slate-800 dark:bg-obsidian-900">
          <header className="border-b border-slate-200 pb-6 dark:border-slate-800">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-100">
              {title}
            </h1>
            <p className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              {lastUpdated}
            </p>
          </header>

          <div className="mt-8 space-y-8">{children}</div>
        </article>
      </main>
    </div>
  );
}
