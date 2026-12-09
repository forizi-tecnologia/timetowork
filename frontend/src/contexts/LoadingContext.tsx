import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { LoadingOverlay } from '@/components/ui/LoadingOverlay';
import { LoadingContext, type LoadingContextValue } from '@/hooks/useLoading';

export function LoadingProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const showLoading = useCallback((nextMessage: string) => {
    setMessage(nextMessage);
    setLoading(true);
  }, []);

  const hideLoading = useCallback(() => {
    setLoading(false);
    setMessage('');
  }, []);

  const value = useMemo<LoadingContextValue>(
    () => ({
      loading,
      message,
      showLoading,
      hideLoading,
    }),
    [loading, message, showLoading, hideLoading],
  );

  return (
    <LoadingContext.Provider value={value}>
      {children}
      <LoadingOverlay visible={loading} message={message} />
    </LoadingContext.Provider>
  );
}
