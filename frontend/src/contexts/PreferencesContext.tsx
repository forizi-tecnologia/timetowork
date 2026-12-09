import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  PreferencesContext,
  type PreferencesContextValue,
  type ThemeMode,
  type TimeFormat,
} from '@/hooks/usePreferences';

const THEME_STORAGE_KEY = 'timetowork_theme';
const TIME_FORMAT_STORAGE_KEY = 'timetowork_time_format';
const DARK_CLASS = 'dark';
const DEFAULT_THEME: ThemeMode = 'dark';
const DEFAULT_TIME_FORMAT: TimeFormat = '24h';

const NEXT_THEME: Record<ThemeMode, ThemeMode> = {
  dark: 'light',
  light: 'dark',
};

const NEXT_TIME_FORMAT: Record<TimeFormat, TimeFormat> = {
  '24h': '12h',
  '12h': '24h',
};

function readInitialTheme(): ThemeMode {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);

    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    return DEFAULT_THEME;
  }

  return DEFAULT_THEME;
}

function readInitialTimeFormat(): TimeFormat {
  try {
    const stored = window.localStorage.getItem(TIME_FORMAT_STORAGE_KEY);

    if (stored === '12h' || stored === '24h') return stored;
  } catch {
    return DEFAULT_TIME_FORMAT;
  }

  return DEFAULT_TIME_FORMAT;
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(readInitialTheme);
  const [timeFormat, setTimeFormatState] = useState<TimeFormat>(readInitialTimeFormat);

  useEffect(() => {
    const root = document.documentElement;

    if (theme === 'dark') root.classList.add(DARK_CLASS);
    else root.classList.remove(DARK_CLASS);

    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors in restricted contexts
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(TIME_FORMAT_STORAGE_KEY, timeFormat);
    } catch {
      // ignore storage errors in restricted contexts
    }
  }, [timeFormat]);

  const setTheme = useCallback((nextTheme: ThemeMode) => {
    setThemeState(nextTheme);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState(prev => NEXT_THEME[prev]);
  }, []);

  const setTimeFormat = useCallback((nextFormat: TimeFormat) => {
    setTimeFormatState(nextFormat);
  }, []);

  const toggleTimeFormat = useCallback(() => {
    setTimeFormatState(prev => NEXT_TIME_FORMAT[prev]);
  }, []);

  const value = useMemo<PreferencesContextValue>(
    () => ({
      theme,
      timeFormat,
      setTheme,
      toggleTheme,
      setTimeFormat,
      toggleTimeFormat,
    }),
    [theme, timeFormat, setTheme, toggleTheme, setTimeFormat, toggleTimeFormat],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}
