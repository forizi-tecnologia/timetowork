import { LoadingSpinner } from './LoadingSpinner';

export interface LoadingOverlayProps {
  visible: boolean;
  message: string;
}

export function LoadingOverlay({ visible, message }: LoadingOverlayProps) {
  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-live="polite"
      aria-label={message}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs dark:bg-black/75"
    >
      <div className="mx-4 flex max-w-sm flex-col items-center gap-3 rounded-2xl bg-white px-8 py-6 text-center shadow-xl dark:border dark:border-slate-800 dark:bg-obsidian-900">
        <LoadingSpinner size="lg" label={message} className="text-sky-600 dark:text-sky-400" />
        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{message}</p>
      </div>
    </div>
  );
}
