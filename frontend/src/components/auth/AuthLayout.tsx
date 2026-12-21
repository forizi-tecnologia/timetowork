import { ArrowLeft, Moon, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AppFooter } from '@/components/layout/AppFooter';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  LanguageToggle,
} from '@/components/ui';
import { useI18n } from '@/hooks/useI18n';
import { usePreferences, type ThemeMode } from '@/hooks/usePreferences';

export interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

const THEME_ICON: Record<ThemeMode, typeof Sun> = {
  dark: Sun,
  light: Moon,
};

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  const { t } = useI18n();
  const { theme, toggleTheme } = usePreferences();

  const ThemeIcon = THEME_ICON[theme];
  const themeLabel =
    theme === 'dark' ? t.common.switchToLightTheme : t.common.switchToDarkTheme;

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-slate-50 text-slate-900 transition-colors dark:bg-obsidian-950 dark:text-slate-100">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[28rem] bg-[radial-gradient(ellipse_at_top,_rgba(14,165,233,0.14),_transparent_65%)] dark:bg-[radial-gradient(ellipse_at_top,_rgba(56,189,248,0.16),_transparent_65%)]"
      />

      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Link
          to="/"
          state={{ showLanding: true }}
          className="inline-flex items-center gap-2.5 rounded-lg text-sm font-medium text-slate-700 transition-colors hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-200 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
          <img
            src="/logo.png"
            alt=""
            className="h-8 w-8 shrink-0 rounded-lg object-contain"
          />
          <span className="font-bold tracking-tight">{t.common.appName}</span>
        </Link>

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
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mb-3 flex flex-col items-center gap-2">
              <img src="/logo.png" alt="" className="h-16 w-16 shrink-0 rounded-2xl object-contain" />
              <span className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {t.common.appName}
              </span>
            </div>
            <h1 className="text-lg font-semibold tracking-tight text-slate-800 dark:text-slate-200">
              {title}
            </h1>
            <CardDescription>{subtitle}</CardDescription>
          </CardHeader>

          <CardContent>{children}</CardContent>

          {footer && <CardFooter className="justify-center">{footer}</CardFooter>}
        </Card>
      </main>

      <AppFooter />
    </div>
  );
}
