import { useContext } from 'react';
import { I18nContext } from '@/hooks/useI18n';
import { enUS } from '@/locales/en-US';
import { LoadingSpinner } from './LoadingSpinner';

export interface LoadingOverlayProps {
  visible: boolean;
  message: string;
}

export function LoadingOverlay({ visible, message }: LoadingOverlayProps) {
  const t = useContext(I18nContext)?.t ?? enUS;

  if (!visible) return null;

  const resolvedMessage = message.trim() || t.common.loading;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-live="polite"
      aria-label={resolvedMessage}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs dark:bg-black/75"
    >
      <div className="mx-4 flex max-w-sm flex-col items-center gap-3 rounded-2xl bg-white px-8 py-6 text-center shadow-xl dark:border dark:border-slate-800 dark:bg-obsidian-900">
        <LoadingSpinner size="lg" label={t.common.processing} className="text-sky-600 dark:text-sky-400" />
        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{resolvedMessage}</p>
      </div>
    </div>
  );
}
