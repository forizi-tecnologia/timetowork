import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/contexts/AuthContext';
import { useAuth } from '@/hooks/useAuth';
import { AUTH_UNAUTHORIZED_EVENT } from '@/services/apiClient';
import { authService } from '@/services/authService';
import type { UserDto } from '@/types/auth';

vi.mock('@/services/authService', () => ({
  authService: {
    getMe: vi.fn(),
    login: vi.fn(),
    loginWithGoogle: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    forgotPassword: vi.fn(),
    validateResetToken: vi.fn(),
    resetPassword: vi.fn(),
  },
}));

const SAMPLE_USER: UserDto = {
  id: 'user-1',
  email: 'dev@forizi.com.br',
  secondaryEmail: null,
  hasPassword: true,
  googleLinked: false,
  googleEmail: null,
  name: 'Dev User',
  rules: 0,
  createdAt: '2026-12-01T10:00:00.000Z',
  lastLoginAt: null,
};

function make401Error(): AxiosError {
  const headers = new AxiosHeaders();
  return new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', undefined, undefined, {
    status: 401,
    statusText: 'Unauthorized',
    headers,
    config: { headers },
    data: { code: 'UNAUTHORIZED', message: 'Authentication required.' },
  });
}

function AuthProbe() {
  const { user, loading, login, loginWithGoogle, register, logout, setAuthenticatedUser } =
    useAuth();

  return (
    <div>
      <span data-testid="loading">{String(loading)}</span>
      <span data-testid="user-email">{user ? user.email : 'anonymous'}</span>
      <button
        type="button"
        onClick={() => void login({ email: 'dev@forizi.com.br', password: 'Password1!' })}
      >
        Login
      </button>
      <button
        type="button"
        onClick={() => void loginWithGoogle({ credential: 'google-jwt', locale: 'en-US' })}
      >
        Google Login
      </button>
      <button
        type="button"
        onClick={() =>
          void register({
            name: 'Dev User',
            email: 'dev@forizi.com.br',
            password: 'Password1!',
            confirmPassword: 'Password1!',
            acceptedTerms: true,
          })
        }
      >
        Register
      </button>
      <button type="button" onClick={() => void logout()}>
        Logout
      </button>
      <button type="button" onClick={() => setAuthenticatedUser(SAMPLE_USER)}>
        Set User
      </button>
    </div>
  );
}

describe('AuthProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should bootstrap authenticated user via getMe on mount', async () => {
    vi.mocked(authService.getMe).mockResolvedValue(SAMPLE_USER);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('false');
    });

    expect(screen.getByTestId('user-email')).toHaveTextContent('dev@forizi.com.br');
    expect(authService.getMe).toHaveBeenCalledTimes(1);
  });

  it('should set user to null quietly when initial getMe returns 401', async () => {
    vi.mocked(authService.getMe).mockRejectedValue(make401Error());

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('false');
    });

    expect(screen.getByTestId('user-email')).toHaveTextContent('anonymous');
  });

  it('should update user on login and clear user on logout or unauthorized event', async () => {
    const user = userEvent.setup();
    vi.mocked(authService.getMe).mockRejectedValue(make401Error());
    vi.mocked(authService.login).mockResolvedValue(SAMPLE_USER);
    vi.mocked(authService.logout).mockResolvedValue(undefined);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('false');
    });

    await user.click(screen.getByRole('button', { name: 'Login' }));
    expect(screen.getByTestId('user-email')).toHaveTextContent('dev@forizi.com.br');

    await user.click(screen.getByRole('button', { name: 'Logout' }));
    expect(screen.getByTestId('user-email')).toHaveTextContent('anonymous');

    await user.click(screen.getByRole('button', { name: 'Set User' }));
    expect(screen.getByTestId('user-email')).toHaveTextContent('dev@forizi.com.br');

    act(() => {
      window.dispatchEvent(new CustomEvent(AUTH_UNAUTHORIZED_EVENT));
    });

    expect(screen.getByTestId('user-email')).toHaveTextContent('anonymous');
  });

  it('should update user on loginWithGoogle', async () => {
    const user = userEvent.setup();
    vi.mocked(authService.getMe).mockRejectedValue(make401Error());
    vi.mocked(authService.loginWithGoogle).mockResolvedValue({
      ...SAMPLE_USER,
      googleLinked: true,
      googleEmail: 'dev@forizi.com.br',
    });

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('false');
    });

    await user.click(screen.getByRole('button', { name: 'Google Login' }));

    expect(authService.loginWithGoogle).toHaveBeenCalledWith({
      credential: 'google-jwt',
      locale: 'en-US',
    });
    expect(screen.getByTestId('user-email')).toHaveTextContent('dev@forizi.com.br');
  });
});
