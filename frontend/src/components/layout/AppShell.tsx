import { BarChart3, CalendarClock, Clock, Menu, Moon, Sun, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { usePreferences, type ThemeMode, type TimeFormat } from '@/hooks/usePreferences';

interface NavItem {
  to: string;
  label: string;
  icon: typeof Clock;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Time Tracking', icon: Clock },
  { to: '/schedule', label: 'Work Schedule', icon: CalendarClock },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
];

const THEME_TOGGLE_META: Record<
  ThemeMode,
  { label: string; icon: typeof Sun }
> = {
  dark: { label: 'Switch to light theme', icon: Sun },
  light: { label: 'Switch to dark theme', icon: Moon },
};

const NEXT_TIME_FORMAT_LABEL: Record<TimeFormat, string> = {
  '24h': 'Switch to 12h format',
  '12h': 'Switch to 24h format',
};

function navLinkClass({ isActive }: { isActive: boolean }): string {
  const base =
    'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500';

  if (isActive)
    return `${base} bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-400`;

  return `${base} text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-obsidian-800 dark:hover:text-slate-100`;
}

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { theme, timeFormat, toggleTheme, toggleTimeFormat } = usePreferences();

  const themeMeta = THEME_TOGGLE_META[theme];
  const ThemeIcon = themeMeta.icon;
  const mobileMenuLabel = mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu';
  const MobileMenuIcon = mobileMenuOpen ? X : Menu;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-obsidian-950 dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs dark:border-slate-800/80 dark:bg-obsidian-900/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <NavLink
            to="/"
            className="flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-sky-400 ring-1 ring-slate-800 dark:bg-sky-500/15 dark:text-sky-400 dark:ring-sky-500/30">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="flex flex-col">
              <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Time to Work
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Working Hours Tracker
              </span>
            </div>
          </NavLink>

          <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
            {NAV_ITEMS.map(item => {
              const Icon = item.icon;
              return (
                <NavLink key={item.to} to={item.to} end={item.to === '/'} className={navLinkClass}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTimeFormat}
              aria-label={`Time format: ${timeFormat}. Switch time format`}
              title={NEXT_TIME_FORMAT_LABEL[timeFormat]}
              className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold tracking-wide text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-slate-700 dark:bg-obsidian-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {timeFormat}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={themeMeta.label}
              title={themeMeta.label}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-slate-700 dark:bg-obsidian-800 dark:text-amber-400 dark:hover:bg-slate-700"
            >
              <ThemeIcon className="h-4 w-4" aria-hidden="true" />
            </button>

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
            aria-label="Mobile navigation"
            className="flex flex-col gap-1 border-t border-slate-100 bg-white px-4 py-3 md:hidden dark:border-slate-800 dark:bg-obsidian-900"
          >
            {NAV_ITEMS.map(item => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setMobileMenuOpen(false)}
                  className={navLinkClass}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        )}
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
