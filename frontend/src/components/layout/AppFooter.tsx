import { APP_VERSION } from '@/config/appInfo';
import { useI18n } from '@/hooks/useI18n';

export interface AppFooterProps {
  compact?: boolean;
}

export function AppFooter({ compact = false }: AppFooterProps) {
  const { t } = useI18n();

  if (compact)
    return (
      <footer className="px-2 pt-3 pb-1 text-xs text-slate-400 dark:text-slate-500">
        <div className="flex items-center justify-between gap-3 tabular-nums">
          <span>
            {t.common.byPrefix}{' '}
            <a
              href={t.common.companyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xs font-semibold text-slate-500 transition-colors hover:text-sky-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-400 dark:hover:text-sky-400"
            >
              {t.common.companyName}
            </a>
          </span>{' '}
          <span className="shrink-0">v{APP_VERSION}</span>
        </div>
      </footer>
    );

  return (
    <footer className="px-4 py-4 text-center text-xs text-slate-400 dark:text-slate-500">
      <p className="tabular-nums">
        {t.common.byPrefix}{' '}
        <a
          href={t.common.companyUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-xs font-semibold text-slate-500 transition-colors hover:text-sky-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-400 dark:hover:text-sky-400"
        >
          {t.common.companyName}
        </a>
        {' · '}v{APP_VERSION}
      </p>
    </footer>
  );
}
