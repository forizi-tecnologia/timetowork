import {
  BarChart3,
  CalendarClock,
  Clock,
  LogOut,
  Moon,
  MoreHorizontal,
  Shield,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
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

function bottomTabClass({ isActive }: { isActive: boolean }): string {
  const base =
    'relative flex flex-1 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-500';

  if (isActive) return `${base} text-sky-600 dark:text-sky-400`;

  return `${base} text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100`;
}

export function AppShell({ children }: { children: ReactNode }) {
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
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

  const mobileTabItems: NavItem[] = [
    { to: '/tracking', label: t.nav.trackingShort, icon: Clock },
    { to: '/schedule', label: t.nav.scheduleShort, icon: CalendarClock },
    { to: '/reports', label: t.nav.reports, icon: BarChart3 },
    { to: '/profile', label: t.nav.profile, icon: User },
  ];

  const ThemeIcon = THEME_TOGGLE_ICON[theme];
  const themeLabel = theme === 'dark' ? t.common.switchToLightTheme : t.common.switchToDarkTheme;

  useEffect(() => {
    if (!moreMenuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMoreMenuOpen(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [moreMenuOpen]);

  async function handleLogout(): Promise<void> {
    if (loggingOut) return;

    setLoggingOut(true);

    try {
      await logout();
      setMoreMenuOpen(false);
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
          <div className="flex h-14 items-center px-4">
            <NavLink
              to="/tracking"
              className="flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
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
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-5 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-6 md:py-5 lg:px-8">
          {children}
        </main>

        <nav
          aria-label={t.nav.mobileLabel}
          className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-200/90 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden dark:border-slate-800/90 dark:bg-obsidian-950/95"
        >
          <div className="grid h-16 grid-cols-5">
            {mobileTabItems.map(item => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/tracking'}
                  onClick={() => setMoreMenuOpen(false)}
                  className={bottomTabClass}
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                          isActive ? 'bg-sky-100 dark:bg-sky-500/20' : ''
                        }`}
                      >
                        <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                      </span>
                      <span className="max-w-full truncate px-0.5 leading-none">{item.label}</span>
                    </>
                  )}
                </NavLink>
              );
            })}

            <button
              type="button"
              onClick={() => setMoreMenuOpen(prev => !prev)}
              aria-label={t.nav.more}
              aria-expanded={moreMenuOpen}
              aria-haspopup="dialog"
              className={`relative flex flex-1 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-500 ${
                moreMenuOpen
                  ? 'text-sky-600 dark:text-sky-400'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <span
                className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                  moreMenuOpen ? 'bg-sky-100 dark:bg-sky-500/20' : ''
                }`}
              >
                <MoreHorizontal className="h-5 w-5 shrink-0" aria-hidden="true" />
              </span>
              <span className="max-w-full truncate px-0.5 leading-none">{t.nav.more}</span>
            </button>
          </div>
        </nav>

        {moreMenuOpen && (
          <div
            className="fixed inset-x-0 top-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 md:hidden"
            role="dialog"
            aria-modal="true"
            aria-label={t.nav.moreSheetTitle}
          >
            <div
              aria-hidden="true"
              onClick={() => setMoreMenuOpen(false)}
              className="fixed inset-x-0 top-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] bg-slate-950/60 backdrop-blur-[1px]"
            />

            <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 rounded-t-2xl border-t border-slate-200 bg-white px-4 pt-3 pb-4 shadow-2xl dark:border-slate-800 dark:bg-obsidian-900">
              <div
                aria-hidden="true"
                className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-700"
              />

              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t.nav.moreSheetTitle}
                </h2>
                <button
                  type="button"
                  onClick={() => setMoreMenuOpen(false)}
                  aria-label={t.nav.closeMenu}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-400 dark:hover:bg-obsidian-800 dark:hover:text-slate-100"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {user && (
                <div className="mb-4 flex items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-3 dark:border-slate-800 dark:bg-obsidian-950/70">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
                    <User className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {user.name}
                    </p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {user.email}
                    </p>
                  </div>
                </div>
              )}

              {user?.rules === ADMIN_RULE && (
                <NavLink
                  to="/admin"
                  onClick={() => setMoreMenuOpen(false)}
                  className={sidebarNavLinkClass}
                >
                  <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t.nav.admin}</span>
                </NavLink>
              )}

              <div className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-slate-50/60 dark:divide-slate-800 dark:border-slate-800 dark:bg-obsidian-950/50">
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    {t.common.languageLabel}
                  </span>
                  <LanguageToggle variant="flag-menu" menuPlacement="top-end" />
                </div>

                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    {theme === 'dark' ? t.common.themeDark : t.common.themeLight}
                  </span>
                  <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label={themeLabel}
                    title={themeLabel}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-slate-700 dark:bg-obsidian-800 dark:text-amber-400 dark:hover:bg-slate-700"
                  >
                    <ThemeIcon className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {user && (
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  disabled={loggingOut}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>{t.common.logout}</span>
                </button>
              )}

              <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 px-1 pt-3 text-xs text-slate-400 tabular-nums dark:border-slate-800 dark:text-slate-500">
                <span>
                  {t.common.byPrefix}{' '}
                  <a
                    href={t.common.companyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-slate-500 transition-colors hover:text-sky-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-400 dark:hover:text-sky-400"
                  >
                    {t.common.companyName}
                  </a>
                </span>
                <span>v{APP_VERSION}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
