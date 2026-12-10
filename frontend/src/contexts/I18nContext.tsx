import axios from 'axios';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { I18nContext, type I18nContextValue } from '@/hooks/useI18n';
import { LOCALES, interpolate, type TranslationSchema } from '@/locales';
import {
  extractApiErrorCode,
  extractApiErrorMessage,
  extractApiErrorParams,
} from '@/services/apiClient';
import type { SupportedLocale } from '@/types/auth';

export const LOCALE_STORAGE_KEY = 'ttw_locale';
const DEFAULT_LOCALE: SupportedLocale = 'en-US';
const DEFAULT_MIN_LUNCH_FALLBACK = 60;

const NEXT_LOCALE: Record<SupportedLocale, SupportedLocale> = {
  'pt-BR': 'en-US',
  'en-US': 'pt-BR',
};

function isSupportedLocale(value: string | null): value is SupportedLocale {
  return value === 'pt-BR' || value === 'en-US';
}

function detectBrowserLocale(): SupportedLocale {
  if (typeof navigator === 'undefined') return DEFAULT_LOCALE;

  const candidates =
    Array.isArray(navigator.languages) && navigator.languages.length > 0
      ? navigator.languages
      : navigator.language
        ? [navigator.language]
        : [];

  return candidates.some(candidate => candidate.toLowerCase().startsWith('pt'))
    ? 'pt-BR'
    : DEFAULT_LOCALE;
}

function readInitialLocale(): SupportedLocale {
  try {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);

    if (isSupportedLocale(stored)) return stored;
  } catch {
    return detectBrowserLocale();
  }

  return detectBrowserLocale();
}

function resolveErrorMessage(
  error: unknown,
  fallback: string,
  dictionary: TranslationSchema,
): string {
  const code = extractApiErrorCode(error);

  if (code && code in dictionary.errors) {
    const template = dictionary.errors[code as keyof TranslationSchema['errors']];
    const params = extractApiErrorParams(error);

    if (template.includes('{minLunchMinutes}') && params.minLunchMinutes === undefined) {
      const serverMessage = axios.isAxiosError(error) ? error.response?.data?.message : undefined;
      const match = typeof serverMessage === 'string' ? serverMessage.match(/(\d+)/) : null;
      params.minLunchMinutes = match ? Number(match[1]) : DEFAULT_MIN_LUNCH_FALLBACK;
    }

    return interpolate(template, params);
  }

  return extractApiErrorMessage(error, fallback);
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<SupportedLocale>(readInitialLocale);

  useEffect(() => {
    document.documentElement.lang = locale;

    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // ignore storage errors in restricted contexts
    }
  }, [locale]);

  const setLocale = useCallback((nextLocale: SupportedLocale) => {
    setLocaleState(nextLocale);
  }, []);

  const toggleLocale = useCallback(() => {
    setLocaleState(prev => NEXT_LOCALE[prev]);
  }, []);

  const t = LOCALES[locale];

  const translateApiError = useCallback(
    (error: unknown, fallback: string) => resolveErrorMessage(error, fallback, t),
    [t],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      setLocale,
      toggleLocale,
      t,
      translateApiError,
    }),
    [locale, setLocale, toggleLocale, t, translateApiError],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
