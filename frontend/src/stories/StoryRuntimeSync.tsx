import { useEffect, type ReactNode } from 'react';
import { useI18n } from '@/hooks/useI18n';
import { usePreferences, type ThemeMode } from '@/hooks/usePreferences';
import type { SupportedLocale } from '@/types/auth';

export interface StoryRuntimeSyncProps {
  theme: ThemeMode;
  locale: SupportedLocale;
  children: ReactNode;
}

export function StoryRuntimeSync({ theme, locale, children }: StoryRuntimeSyncProps) {
  const { setTheme } = usePreferences();
  const { setLocale } = useI18n();

  useEffect(() => {
    setTheme(theme);
  }, [theme, setTheme]);

  useEffect(() => {
    setLocale(locale);
  }, [locale, setLocale]);

  return (
    <div className="min-h-full bg-slate-50 p-4 text-slate-900 dark:bg-obsidian-950 dark:text-slate-100">
      {children}
    </div>
  );
}
