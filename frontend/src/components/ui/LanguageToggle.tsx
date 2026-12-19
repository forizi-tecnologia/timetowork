import { Check, Languages } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/hooks/useI18n';
import type { SupportedLocale } from '@/types/auth';

export interface LanguageToggleProps {
  className?: string;
  variant?: 'pill' | 'flag-menu';
  menuPlacement?: 'bottom-start' | 'top-end';
}

const MENU_PLACEMENT_CLASS: Record<'bottom-start' | 'top-end', string> = {
  'bottom-start': 'top-full left-0 mt-1.5',
  'top-end': 'bottom-full right-0 mb-1.5',
};

interface FlagOption {
  locale: SupportedLocale;
  label: string;
}

const FLAG_OPTIONS: readonly FlagOption[] = [
  { locale: 'pt-BR', label: 'Português (BR)' },
  { locale: 'en-US', label: 'English (US)' },
];

function CountryFlag({ locale }: { locale: SupportedLocale }) {
  if (locale === 'pt-BR')
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5 rounded-full" aria-hidden="true">
        <rect width="24" height="24" fill="#009b3a" />
        <polygon points="12,3 21,12 12,21 3,12" fill="#fedf00" />
        <circle cx="12" cy="12" r="4.2" fill="#002776" />
        <path
          d="M8.3 11.4c2.4-.9 5-.6 7.4.7"
          fill="none"
          stroke="#ffffff"
          strokeWidth="1"
          strokeLinecap="round"
        />
      </svg>
    );

  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 rounded-full" aria-hidden="true">
      <rect width="24" height="24" fill="#b22234" />
      <rect y="3" width="24" height="2.2" fill="#ffffff" />
      <rect y="7.4" width="24" height="2.2" fill="#ffffff" />
      <rect y="11.8" width="24" height="2.2" fill="#ffffff" />
      <rect y="16.2" width="24" height="2.2" fill="#ffffff" />
      <rect y="20.6" width="24" height="2.2" fill="#ffffff" />
      <rect width="12" height="12.5" fill="#3c3b6e" />
      <circle cx="3.5" cy="3.5" r="0.8" fill="#ffffff" />
      <circle cx="6.5" cy="3.5" r="0.8" fill="#ffffff" />
      <circle cx="9.5" cy="3.5" r="0.8" fill="#ffffff" />
      <circle cx="5" cy="6.2" r="0.8" fill="#ffffff" />
      <circle cx="8" cy="6.2" r="0.8" fill="#ffffff" />
      <circle cx="3.5" cy="9" r="0.8" fill="#ffffff" />
      <circle cx="6.5" cy="9" r="0.8" fill="#ffffff" />
      <circle cx="9.5" cy="9" r="0.8" fill="#ffffff" />
    </svg>
  );
}

export function LanguageToggle({
  className = '',
  variant = 'pill',
  menuPlacement = 'bottom-start',
}: LanguageToggleProps) {
  const { locale, setLocale, toggleLocale, t } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const actionLabel = locale === 'pt-BR' ? t.common.switchToEnUs : t.common.switchToPtBr;

  useEffect(() => {
    if (!menuOpen) return;

    function handlePointerDown(event: MouseEvent): void {
      if (containerRef.current && !containerRef.current.contains(event.target as Node))
        setMenuOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') setMenuOpen(false);
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  if (variant === 'flag-menu')
    return (
      <div ref={containerRef} className={`relative inline-block ${className}`}>
        <button
          type="button"
          onClick={() => setMenuOpen(prev => !prev)}
          aria-label={t.common.languageLabel}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          title={t.common.languageLabel}
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-slate-50 shadow-2xs transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-slate-700 dark:bg-obsidian-800 dark:hover:bg-slate-700"
        >
          <CountryFlag locale={locale} />
        </button>

        {menuOpen && (
          <div
            role="menu"
            aria-label={t.common.languageLabel}
            className={`absolute z-40 w-44 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-obsidian-900 dark:shadow-black/50 ${MENU_PLACEMENT_CLASS[menuPlacement]}`}
          >
            {FLAG_OPTIONS.map(option => {
              const selected = option.locale === locale;
              return (
                <button
                  key={option.locale}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  onClick={() => {
                    setLocale(option.locale);
                    setMenuOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                    selected
                      ? 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-obsidian-800'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <CountryFlag locale={option.locale} />
                    <span>{option.label}</span>
                  </span>
                  {selected && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );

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
