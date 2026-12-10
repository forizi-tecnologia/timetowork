import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { LoadingSpinner } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useI18n } from '@/hooks/useI18n';

export interface PublicOnlyRouteProps {
  children: ReactNode;
}

export function PublicOnlyRoute({ children }: PublicOnlyRouteProps) {
  const { user, loading } = useAuth();
  const { t } = useI18n();

  if (loading)
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 px-4 text-slate-700 dark:bg-obsidian-950 dark:text-slate-300">
        <LoadingSpinner size="lg" label={t.auth.session.loadingUser} />
        <p className="text-sm font-medium">{t.auth.session.loadingUser}</p>
      </div>
    );

  if (user) return <Navigate to="/tracking" replace />;

  return <>{children}</>;
}
