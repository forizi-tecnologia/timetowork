import axios from 'axios';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AuthContext, type AuthContextValue } from '@/hooks/useAuth';
import { AUTH_UNAUTHORIZED_EVENT } from '@/services/apiClient';
import { authService } from '@/services/authService';
import type { GoogleLoginPayload, LoginPayload, RegisterPayload, UserDto } from '@/types/auth';
import { markHasLoggedInBefore } from '@/utils/authStorage';

const HTTP_UNAUTHORIZED = 401;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserDto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function bootstrapSession() {
      try {
        const currentUser = await authService.getMe();
        markHasLoggedInBefore();

        if (active) setUser(currentUser);
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    }

    void bootstrapSession();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    function handleUnauthorized() {
      setUser(null);
    }

    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);

    return () => {
      window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
    };
  }, []);

  const login = useCallback(async (payload: LoginPayload) => {
    const authenticatedUser = await authService.login(payload);
    markHasLoggedInBefore();
    setUser(authenticatedUser);
    return authenticatedUser;
  }, []);

  const loginWithGoogle = useCallback(async (payload: GoogleLoginPayload) => {
    const authenticatedUser = await authService.loginWithGoogle(payload);
    markHasLoggedInBefore();
    setUser(authenticatedUser);
    return authenticatedUser;
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const authenticatedUser = await authService.register(payload);
    markHasLoggedInBefore();
    setUser(authenticatedUser);
    return authenticatedUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
      setUser(null);
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === HTTP_UNAUTHORIZED) {
        setUser(null);
        return;
      }

      throw error;
    }
  }, []);

  const setAuthenticatedUser = useCallback((nextUser: UserDto | null) => {
    if (nextUser) markHasLoggedInBefore();

    setUser(nextUser);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const currentUser = await authService.getMe();
      markHasLoggedInBefore();
      setUser(currentUser);
      return currentUser;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      login,
      loginWithGoogle,
      register,
      logout,
      setAuthenticatedUser,
      refreshUser,
    }),
    [user, loading, login, loginWithGoogle, register, logout, setAuthenticatedUser, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
