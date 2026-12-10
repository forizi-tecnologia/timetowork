import { Languages } from 'lucide-react';
import { useI18n } from '@/hooks/useI18n';

export interface LanguageToggleProps {
  className?: string;
}

export function LanguageToggle({ className = '' }: LanguageToggleProps) {
  const { locale, toggleLocale, t } = useI18n();
  const actionLabel = locale === 'pt-BR' ? t.common.switchToEnUs : t.common.switchToPtBr;

  return (
    <button
      type="button"
      onClick={toggleLocale}
      aria-label={actionLabel}
      title={actionLabel}
      className={`inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold tracking-wide text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-slate-700 dark:bg-obsidian-800 dark:text-slate-200 dark:hover:bg-slate-700 ${className}`}
    >
      <Languages className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
      <span>{t.common.languageToggleShort}</span>
    </button>
  );
}
