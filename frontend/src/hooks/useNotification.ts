import { createContext, useContext } from 'react';
import type { NotificationTone } from '@/types/common';

export interface NotifyInput {
  tone: NotificationTone;
  title: string;
  message?: string;
  durationMs?: number;
}

export interface NotificationContextValue {
  notify: (input: NotifyInput) => void;
  success: (title: string, message?: string) => void;
  error: (title: string, message?: string) => void;
  warning: (title: string, message?: string) => void;
  info: (title: string, message?: string) => void;
  dismiss: (id: string) => void;
}

export const NotificationContext = createContext<NotificationContextValue | null>(null);

export function useNotification(): NotificationContextValue {
  const context = useContext(NotificationContext);

  if (!context)
    throw new Error('useNotification must be used within a NotificationProvider');

  return context;
}
