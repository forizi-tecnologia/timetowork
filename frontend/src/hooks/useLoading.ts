import { createContext, useContext } from 'react';

export interface LoadingContextValue {
  loading: boolean;
  message: string;
  showLoading: (message: string) => void;
  hideLoading: () => void;
}

export const LoadingContext = createContext<LoadingContextValue | null>(null);

export function useLoading(): LoadingContextValue {
  const context = useContext(LoadingContext);

  if (!context)
    throw new Error('useLoading must be used within a LoadingProvider');

  return context;
}
