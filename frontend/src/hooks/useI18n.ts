import { createContext, useContext } from 'react';
import type { TranslationSchema } from '@/locales';
import type { SupportedLocale } from '@/types/auth';

export interface I18nContextValue {
  locale: SupportedLocale;
  setLocale: (locale: SupportedLocale) => void;
  toggleLocale: () => void;
  t: TranslationSchema;
  translateApiError: (error: unknown, fallback: string) => string;
}

export const I18nContext = createContext<I18nContextValue | null>(null);

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);

  if (!context)
    throw new Error('useI18n must be used within an I18nProvider');

  return context;
}
