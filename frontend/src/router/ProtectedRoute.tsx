import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { LoadingSpinner } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useI18n } from '@/hooks/useI18n';

export interface ProtectedRouteProps {
  children: ReactNode;
}

function buildSafeFrom(pathname: string, search: string, hash: string): string {
  const candidate = `${pathname}${search}${hash}`;

  if (candidate.startsWith('/') && !candidate.startsWith('//')) return candidate;

  return '/tracking';
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  const location = useLocation();

  if (loading)
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 px-4 text-slate-700 dark:bg-obsidian-950 dark:text-slate-300">
        <LoadingSpinner size="lg" label={t.auth.session.loadingUser} />
        <p className="text-sm font-medium">{t.auth.session.loadingUser}</p>
      </div>
    );

  if (!user) {
    const safeFrom = buildSafeFrom(location.pathname, location.search, location.hash);
    return <Navigate to="/login" state={{ from: safeFrom }} replace />;
  }

  return <AppShell>{children}</AppShell>;
}
