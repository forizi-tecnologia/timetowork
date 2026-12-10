import { Clock, Menu, Moon, Sun, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, LanguageToggle } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useI18n } from '@/hooks/useI18n';
import { usePreferences, type ThemeMode } from '@/hooks/usePreferences';

export interface PublicHeaderProps {
  showAnchors?: boolean;
}

const THEME_ICON: Record<ThemeMode, typeof Sun> = {
  dark: Sun,
  light: Moon,
};

export function PublicHeader({ showAnchors = false }: PublicHeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, loading: authLoading } = useAuth();
  const { t } = useI18n();
  const { theme, toggleTheme } = usePreferences();

  const ThemeIcon = THEME_ICON[theme];
  const themeLabel =
    theme === 'dark' ? t.common.switchToLightTheme : t.common.switchToDarkTheme;
  const MobileMenuIcon = mobileMenuOpen ? X : Menu;
  const mobileMenuLabel = mobileMenuOpen ? t.nav.closeMenu : t.nav.openMenu;

  const closeMobileMenu = () => setMobileMenuOpen(false);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800/80 dark:bg-obsidian-950/85">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6">
        <Link
          to="/"
          className="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-sky-400 ring-1 ring-slate-800 dark:bg-sky-500/15 dark:text-sky-400 dark:ring-sky-500/30">
            <Clock className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="truncate text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t.common.appName}
          </span>
        </Link>

        {showAnchors && (
          <nav aria-label={t.nav.primaryLabel} className="hidden items-center gap-6 md:flex">
            <a
              href="#how-it-works"
              className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-300 dark:hover:text-slate-100"
            >
              {t.landing.nav.howItWorks}
            </a>
            <a
              href="#features"
              className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-300 dark:hover:text-slate-100"
            >
              {t.landing.nav.features}
            </a>
          </nav>
        )}

        <div className="flex shrink-0 items-center gap-2">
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

          <div className="hidden items-center gap-2 md:flex">
            {user && (
              <Link to="/tracking">
                <Button variant="primary" size="sm">
                  {t.landing.nav.openTimeTracking}
                </Button>
              </Link>
            )}

            {!user && !authLoading && (
              <>
                <Link to="/login">
                  <Button variant="ghost" size="sm">
                    {t.landing.nav.login}
                  </Button>
                </Link>
                <Link to="/register">
                  <Button variant="primary" size="sm">
                    {t.landing.nav.createAccount}
                  </Button>
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(prev => !prev)}
            aria-label={mobileMenuLabel}
            aria-expanded={mobileMenuOpen}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 md:hidden dark:text-slate-300 dark:hover:bg-obsidian-800"
          >
            <MobileMenuIcon className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav
          aria-label={t.nav.mobileLabel}
          className="flex flex-col gap-2 border-t border-slate-200/80 bg-white/95 px-4 py-3 md:hidden dark:border-slate-800/80 dark:bg-obsidian-950/95"
        >
          {showAnchors && (
            <div className="flex flex-col gap-1 pb-2">
              <a
                href="#how-it-works"
                onClick={closeMobileMenu}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-obsidian-800"
              >
                {t.landing.nav.howItWorks}
              </a>
              <a
                href="#features"
                onClick={closeMobileMenu}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-obsidian-800"
              >
                {t.landing.nav.features}
              </a>
            </div>
          )}

          {user && (
            <Link to="/tracking" onClick={closeMobileMenu}>
              <Button variant="primary" size="sm" className="w-full">
                {t.landing.nav.openTimeTracking}
              </Button>
            </Link>
          )}

          {!user && !authLoading && (
            <div className="flex flex-col gap-2">
              <Link to="/login" onClick={closeMobileMenu}>
                <Button variant="secondary" size="sm" className="w-full">
                  {t.landing.nav.login}
                </Button>
              </Link>
              <Link to="/register" onClick={closeMobileMenu}>
                <Button variant="primary" size="sm" className="w-full">
                  {t.landing.nav.createAccount}
                </Button>
              </Link>
            </div>
          )}
        </nav>
      )}
    </header>
  );
}
