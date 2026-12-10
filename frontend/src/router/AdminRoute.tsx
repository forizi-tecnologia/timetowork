import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';

export interface AdminRouteProps {
  children: ReactNode;
}

const ADMIN_RULE = 1;

export function AdminRoute({ children }: AdminRouteProps) {
  const { user } = useAuth();

  if (!user) return <Navigate to="/login" replace />;

  if (user.rules !== ADMIN_RULE) return <Navigate to="/tracking" replace />;

  return <>{children}</>;
}
