import { createContext, useContext } from 'react';
import type { GoogleLoginPayload, LoginPayload, RegisterPayload, UserDto } from '@/types/auth';

export interface AuthContextValue {
  user: UserDto | null;
  loading: boolean;
  login: (payload: LoginPayload) => Promise<UserDto>;
  loginWithGoogle: (payload: GoogleLoginPayload) => Promise<UserDto>;
  register: (payload: RegisterPayload) => Promise<UserDto>;
  logout: () => Promise<void>;
  setAuthenticatedUser: (user: UserDto | null) => void;
  refreshUser: () => Promise<UserDto | null>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context)
    throw new Error('useAuth must be used within an AuthProvider');

  return context;
}
