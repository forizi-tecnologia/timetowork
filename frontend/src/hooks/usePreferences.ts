import { createContext, useContext } from 'react';

export type ThemeMode = 'dark' | 'light';
export type TimeFormat = '24h' | '12h';

export interface PreferencesContextValue {
  theme: ThemeMode;
  timeFormat: TimeFormat;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setTimeFormat: (format: TimeFormat) => void;
  toggleTimeFormat: () => void;
}

export const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export function usePreferences(): PreferencesContextValue {
  const context = useContext(PreferencesContext);

  if (!context)
    throw new Error('usePreferences must be used within a PreferencesProvider');

  return context;
}
