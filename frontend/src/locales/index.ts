import type { SupportedLocale } from '@/types/auth';
import { enUS } from './en-US';
import { ptBR } from './pt-BR';
import type { TranslationSchema } from './types';

export const LOCALES: Record<SupportedLocale, TranslationSchema> = {
  'en-US': enUS,
  'pt-BR': ptBR,
};

export function interpolate(
  template: string,
  params: Record<string, string | number>,
): string {
  let result = template;

  for (const [key, value] of Object.entries(params))
    result = result.replaceAll(`{${key}}`, String(value));

  return result;
}

export type { LegalListSection, LegalSection, TranslationSchema } from './types';
