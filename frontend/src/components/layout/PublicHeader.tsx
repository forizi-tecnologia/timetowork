import { Menu, Moon, Sun, X } from 'lucide-react';
import { useEffect, useState } from 'react';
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

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800/80 dark:bg-obsidian-950/85">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <img
              src="/logo.png"
              alt=""
              className="h-9 w-9 shrink-0 rounded-xl object-contain"
            />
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
      </header>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label={t.nav.mobileLabel}>
          <div
            aria-hidden="true"
            onClick={closeMobileMenu}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px] transition-opacity"
          />

          <nav
            aria-label={t.nav.mobileLabel}
            className="relative z-10 flex h-full w-4/5 max-w-sm flex-col border-r border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-obsidian-950"
          >
            <div className="flex h-16 items-center justify-between border-b border-slate-200/80 px-4 dark:border-slate-800/80">
              <Link
                to="/"
                onClick={closeMobileMenu}
                className="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              >
                <img
                  src="/logo.png"
                  alt=""
                  className="h-8 w-8 shrink-0 rounded-xl object-contain"
                />
                <span className="truncate text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {t.common.appName}
                </span>
              </Link>

              <button
                type="button"
                onClick={closeMobileMenu}
                aria-label={t.nav.closeMenu}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-300 dark:hover:bg-obsidian-800"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-1 flex-col justify-between gap-6 overflow-y-auto px-4 py-5">
              {showAnchors ? (
                <div className="flex flex-col gap-1">
                  <a
                    href="#how-it-works"
                    onClick={closeMobileMenu}
                    className="rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-200 dark:hover:bg-obsidian-800"
                  >
                    {t.landing.nav.howItWorks}
                  </a>
                  <a
                    href="#features"
                    onClick={closeMobileMenu}
                    className="rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-200 dark:hover:bg-obsidian-800"
                  >
                    {t.landing.nav.features}
                  </a>
                </div>
              ) : (
                <div />
              )}

              <div className="flex flex-col gap-2.5 border-t border-slate-200/80 pt-4 dark:border-slate-800/80">
                {user && (
                  <Link to="/tracking" onClick={closeMobileMenu}>
                    <Button variant="primary" size="md" className="w-full">
                      {t.landing.nav.openTimeTracking}
                    </Button>
                  </Link>
                )}

                {!user && !authLoading && (
                  <>
                    <Link to="/login" onClick={closeMobileMenu}>
                      <Button variant="secondary" size="md" className="w-full">
                        {t.landing.nav.login}
                      </Button>
                    </Link>
                    <Link to="/register" onClick={closeMobileMenu}>
                      <Button variant="primary" size="md" className="w-full">
                        {t.landing.nav.createAccount}
                      </Button>
                    </Link>
                  </>
                )}
              </div>
            </div>
          </nav>
        </div>
      )}
    </>
  );
}
