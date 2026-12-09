import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { NotificationContainer } from '@/components/ui/NotificationContainer';
import {
  NotificationContext,
  type NotificationContextValue,
  type NotifyInput,
} from '@/hooks/useNotification';
import type { NotificationItem } from '@/types/common';

const DEFAULT_DURATION_MS = 4500;

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setNotifications(prev => prev.filter(item => item.id !== id));
  }, []);

  const notify = useCallback(
    ({ tone, title, message, durationMs = DEFAULT_DURATION_MS }: NotifyInput) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      setNotifications(prev => [...prev, { id, tone, title, message }]);

      if (durationMs > 0)
        window.setTimeout(() => dismiss(id), durationMs);
    },
    [dismiss],
  );

  const value = useMemo<NotificationContextValue>(
    () => ({
      notify,
      success: (title, message) => notify({ tone: 'success', title, message }),
      error: (title, message) => notify({ tone: 'error', title, message }),
      warning: (title, message) => notify({ tone: 'warning', title, message }),
      info: (title, message) => notify({ tone: 'info', title, message }),
      dismiss,
    }),
    [notify, dismiss],
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
      <NotificationContainer notifications={notifications} onDismiss={dismiss} />
    </NotificationContext.Provider>
  );
}
