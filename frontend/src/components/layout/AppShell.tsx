import { BarChart3, CalendarClock, Clock, LogOut, Menu, Moon, Shield, Sun, User, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { AppFooter } from '@/components/layout/AppFooter';
import { LanguageToggle } from '@/components/ui';
import { APP_VERSION } from '@/config/appInfo';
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

function sidebarNavLinkClass({ isActive }: { isActive: boolean }): string {
  const base =
    'group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500';

  if (isActive)
    return `${base} bg-sky-50 text-sky-700 shadow-2xs ring-1 ring-sky-200/80 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30`;

  return `${base} text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-obsidian-800/80 dark:hover:text-slate-100`;
}

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const { theme, toggleTheme } = usePreferences();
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
    <div className="flex min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-obsidian-950 dark:text-slate-100">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200/90 bg-white/95 md:sticky md:top-0 md:flex md:h-screen dark:border-slate-800/80 dark:bg-obsidian-900/95">
        <div className="px-5 pt-5 pb-4">
          <NavLink
            to="/tracking"
            className="flex items-center gap-3 rounded-xl p-1 transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <img
              src="/logo.png"
              alt=""
              className="h-9 w-9 shrink-0 rounded-xl object-contain"
            />
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {t.common.appName}
              </span>
              <span className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {t.common.tagline}
              </span>
            </div>
          </NavLink>
        </div>

        <nav aria-label={t.nav.primaryLabel} className="flex-1 space-y-1.5 overflow-y-auto px-3 py-2">
          {navItems.map(item => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/tracking'}
                className={sidebarNavLinkClass}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-slate-200/80 px-3 pt-3 pb-3 dark:border-slate-800/80">
          <div className="mb-3 flex items-center justify-between gap-2 px-1">
            <LanguageToggle variant="flag-menu" />

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={themeLabel}
              title={themeLabel}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-slate-700 dark:bg-obsidian-800 dark:text-amber-400 dark:hover:bg-slate-700"
            >
              <ThemeIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {user && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/70 bg-slate-50/80 px-3 py-2.5 dark:border-slate-800 dark:bg-obsidian-950/60">
              <Link
                to="/profile"
                aria-label={t.profile.openProfileAria}
                className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left transition-colors hover:text-sky-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:hover:text-sky-400"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
                  <User className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p
                    title={user.name}
                    className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100"
                  >
                    {getFirstName(user.name)}
                  </p>
                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {user.email}
                  </p>
                </div>
              </Link>

              <button
                type="button"
                onClick={() => void handleLogout()}
                disabled={loggingOut}
                aria-label={t.common.logout}
                title={t.common.logout}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          <AppFooter compact />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-sm md:hidden dark:border-slate-800/80 dark:bg-obsidian-950/85">
          <div className="flex h-14 items-center justify-between gap-3 px-4">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(prev => !prev)}
                aria-label={mobileMenuLabel}
                aria-expanded={mobileMenuOpen}
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-300 dark:hover:bg-obsidian-800"
              >
                <MobileMenuIcon className="h-5 w-5" aria-hidden="true" />
              </button>

              <NavLink
                to="/tracking"
                className="flex items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              >
                <img
                  src="/logo.png"
                  alt=""
                  className="h-7 w-7 shrink-0 rounded-lg object-contain"
                />
                <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {t.common.appName}
                </span>
              </NavLink>
            </div>

            <div className="flex items-center gap-2">
              <LanguageToggle variant="flag-menu" />

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={themeLabel}
                title={themeLabel}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-slate-700 dark:bg-obsidian-800 dark:text-amber-400 dark:hover:bg-slate-700"
              >
                <ThemeIcon className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {mobileMenuOpen && (
            <nav
              aria-label={t.nav.mobileLabel}
              className="flex flex-col gap-1 border-t border-slate-100 bg-white px-4 py-3 dark:border-slate-800 dark:bg-obsidian-900"
            >
              {navItems.map(item => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/tracking'}
                    onClick={() => setMobileMenuOpen(false)}
                    className={sidebarNavLinkClass}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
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

              <div className="flex items-center justify-between gap-3 px-3 pt-2 text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                <span>
                  {t.common.byPrefix} {t.common.companyName}
                </span>
                <span>v{APP_VERSION}</span>
              </div>
            </nav>
          )}
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
