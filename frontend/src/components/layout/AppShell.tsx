import { BarChart3, CalendarClock, Clock, Menu, Moon, Shield, Sun, User, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { AppFooter } from '@/components/layout/AppFooter';
import { LanguageToggle } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useI18n } from '@/hooks/useI18n';
import { useNotification } from '@/hooks/useNotification';
import { usePreferences, type ThemeMode } from '@/hooks/usePreferences';

interface NavItem {
  to: string;
  label: string;
  icon: typeof Clock;
}

const ADMIN_RULE = 1;

const THEME_TOGGLE_ICON: Record<ThemeMode, typeof Sun> = {
  dark: Sun,
  light: Moon,
};

function getFirstName(name: string): string {
  const trimmed = name.trim();
  const first = trimmed.split(/\s+/)[0];

  return first || trimmed;
}

function navLinkClass({ isActive }: { isActive: boolean }): string {
  const base =
    'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500';

  if (isActive)
    return `${base} bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-400`;

  return `${base} text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-obsidian-800 dark:hover:text-slate-100`;
}

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const { theme, timeFormat, toggleTheme, toggleTimeFormat } = usePreferences();
  const { t, translateApiError } = useI18n();
  const { user, logout } = useAuth();
  const notification = useNotification();
  const navigate = useNavigate();

  const navItems: NavItem[] = [
    { to: '/tracking', label: t.nav.timeTracking, icon: Clock },
    { to: '/schedule', label: t.nav.workSchedule, icon: CalendarClock },
    { to: '/reports', label: t.nav.reports, icon: BarChart3 },
  ];

  if (user?.rules === ADMIN_RULE)
    navItems.push({ to: '/admin', label: t.nav.admin, icon: Shield });

  const ThemeIcon = THEME_TOGGLE_ICON[theme];
  const themeLabel = theme === 'dark' ? t.common.switchToLightTheme : t.common.switchToDarkTheme;
  const nextTimeFormatLabel =
    timeFormat === '24h' ? t.common.switchTo12hFormat : t.common.switchTo24hFormat;
  const timeFormatAriaLabel = `${t.common.timeFormatLabel}: ${timeFormat}. ${nextTimeFormatLabel}`;
  const mobileMenuLabel = mobileMenuOpen ? t.nav.closeMenu : t.nav.openMenu;
  const MobileMenuIcon = mobileMenuOpen ? X : Menu;

  async function handleLogout(): Promise<void> {
    if (loggingOut) return;

    setLoggingOut(true);
    try {
      await logout();
      setMobileMenuOpen(false);
      notification.info(t.auth.session.loggedOut);
      navigate('/login');
    } catch (error) {
      notification.error(
        t.auth.session.logoutError,
        translateApiError(error, t.dashboard.notifications.genericRetry),
      );
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 transition-colors dark:bg-obsidian-950 dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs dark:border-slate-800/80 dark:bg-obsidian-900/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <NavLink
            to="/tracking"
            className="flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <img
              src="/logo.png"
              alt=""
              className="h-9 w-9 shrink-0 rounded-xl object-contain"
            />
            <div className="flex flex-col">
              <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {t.common.appName}
              </span>
              <span className="hidden text-[11px] font-medium text-slate-500 sm:block dark:text-slate-400">
                {t.common.tagline}
              </span>
            </div>
          </NavLink>

          <nav aria-label={t.nav.primaryLabel} className="hidden items-center gap-1 md:flex">
            {navItems.map(item => {
              const Icon = item.icon;
              return (
                <NavLink key={item.to} to={item.to} end={item.to === '/tracking'} className={navLinkClass}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <LanguageToggle />

            <button
              type="button"
              onClick={toggleTimeFormat}
              aria-label={timeFormatAriaLabel}
              title={nextTimeFormatLabel}
              className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold tracking-wide text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-slate-700 dark:bg-obsidian-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {timeFormat}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={themeLabel}
              title={themeLabel}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-slate-700 dark:bg-obsidian-800 dark:text-amber-400 dark:hover:bg-slate-700"
            >
              <ThemeIcon className="h-4 w-4" aria-hidden="true" />
            </button>

            {user && (
              <div className="hidden flex-col items-end border-l border-slate-200 pl-3 md:flex dark:border-slate-700">
                <Link
                  to="/profile"
                  aria-label={t.profile.openProfileAria}
                  className="inline-flex items-center gap-1.5 rounded-md text-xs font-semibold text-slate-700 transition-colors hover:text-sky-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-200 dark:hover:text-sky-400"
                >
                  <User
                    className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400"
                    aria-hidden="true"
                  />
                  <span title={user.name} className="max-w-[120px] truncate">
                    {getFirstName(user.name)}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  disabled={loggingOut}
                  className="text-[11px] font-medium leading-tight text-rose-600/85 transition-colors hover:text-rose-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50 dark:text-rose-400/85 dark:hover:text-rose-300"
                >
                  {t.common.logout}
                </button>
              </div>
            )}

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
            className="flex flex-col gap-1 border-t border-slate-100 bg-white px-4 py-3 md:hidden dark:border-slate-800 dark:bg-obsidian-900"
          >
            {navItems.map(item => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/tracking'}
                  onClick={() => setMobileMenuOpen(false)}
                  className={navLinkClass}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}

            {user && (
              <div className="mt-2 flex items-center justify-between gap-3 border-t border-slate-100 px-3 pt-3 dark:border-slate-800">
                <Link
                  to="/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label={t.profile.openProfileAria}
                  className="inline-flex min-w-0 items-center gap-2 rounded-md text-sm font-semibold text-slate-700 transition-colors hover:text-sky-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-200 dark:hover:text-sky-400"
                >
                  <User
                    className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400"
                    aria-hidden="true"
                  />
                  <span title={user.name} className="truncate">
                    {getFirstName(user.name)}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  disabled={loggingOut}
                  className="shrink-0 text-xs font-medium text-rose-600/85 transition-colors hover:text-rose-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50 dark:text-rose-400/85 dark:hover:text-rose-300"
                >
                  {t.common.logout}
                </button>
              </div>
            )}
          </nav>
        )}
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>

      <AppFooter />
    </div>
  );
}
