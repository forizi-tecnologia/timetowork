import { useContext } from 'react';
import { Loader2 } from 'lucide-react';
import { I18nContext } from '@/hooks/useI18n';
import { enUS } from '@/locales/en-US';

export interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  className?: string;
}

const SIZE_CLASS: Record<NonNullable<LoadingSpinnerProps['size']>, string> = {
  sm: 'h-4 w-4',
  md: 'h-6 w-6',
  lg: 'h-10 w-10',
};

export function LoadingSpinner({ size = 'md', label, className = '' }: LoadingSpinnerProps) {
  const t = useContext(I18nContext)?.t ?? enUS;
  const resolvedLabel = label ?? t.common.loading;

  return (
    <span role="status" aria-label={resolvedLabel} className={`inline-flex items-center justify-center ${className}`}>
      <Loader2 className={`animate-spin ${SIZE_CLASS[size]}`} aria-hidden="true" />
      <span className="sr-only">{resolvedLabel}</span>
    </span>
  );
}
