import { useContext } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { I18nContext } from '@/hooks/useI18n';
import { enUS } from '@/locales/en-US';
import type { SupportedLocale } from '@/types/auth';
import type { NotificationItem, NotificationTone } from '@/types/common';

export interface NotificationContainerProps {
  notifications: NotificationItem[];
  onDismiss: (id: string) => void;
}

const TONE_STYLES: Record<NotificationTone, { container: string; icon: string }> = {
  success: {
    container:
      'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-obsidian-900 dark:text-emerald-200',
    icon: 'text-emerald-600 dark:text-emerald-400',
  },
  error: {
    container:
      'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/30 dark:bg-obsidian-900 dark:text-rose-200',
    icon: 'text-rose-600 dark:text-rose-400',
  },
  warning: {
    container:
      'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-obsidian-900 dark:text-amber-200',
    icon: 'text-amber-600 dark:text-amber-400',
  },
  info: {
    container:
      'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-500/30 dark:bg-obsidian-900 dark:text-sky-200',
    icon: 'text-sky-600 dark:text-sky-400',
  },
};

const TONE_ICONS: Record<NotificationTone, typeof CheckCircle2> = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
};

const TONE_ROLE: Record<NotificationTone, 'alert' | 'status'> = {
  success: 'status',
  error: 'alert',
  warning: 'status',
  info: 'status',
};

const REGION_LABEL: Record<SupportedLocale, string> = {
  'en-US': 'Notifications',
  'pt-BR': 'Notificações',
};

export function NotificationContainer({ notifications, onDismiss }: NotificationContainerProps) {
  const i18n = useContext(I18nContext);
  const t = i18n?.t ?? enUS;
  const locale = i18n?.locale ?? 'en-US';

  if (notifications.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label={REGION_LABEL[locale]}
      className="fixed right-4 top-4 z-50 flex w-full max-w-sm flex-col gap-2.5"
    >
      {notifications.map(item => {
        const Icon = TONE_ICONS[item.tone];
        const styles = TONE_STYLES[item.tone];

        return (
          <div
            key={item.id}
            role={TONE_ROLE[item.tone]}
            className={`flex items-start gap-3 rounded-xl border p-4 shadow-lg dark:shadow-black/50 ${styles.container}`}
          >
            <Icon className={`h-5 w-5 shrink-0 ${styles.icon}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{item.title}</p>
              {item.message && <p className="mt-0.5 text-xs opacity-90">{item.message}</p>}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(item.id)}
              aria-label={t.common.dismissNotification}
              className="rounded-md p-1 opacity-70 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
