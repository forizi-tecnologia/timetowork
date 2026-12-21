import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders } from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_VERSION } from '@/config/appInfo';
import { I18nProvider, LOCALE_STORAGE_KEY } from '@/contexts/I18nContext';
import { LoadingProvider } from '@/contexts/LoadingContext';
import { NotificationProvider } from '@/contexts/NotificationContext';
import { PreferencesProvider } from '@/contexts/PreferencesContext';
import { AuthContext, type AuthContextValue } from '@/hooks/useAuth';
import { LoginPage } from '@/pages/auth/LoginPage';
import { authService } from '@/services/authService';
import type { UserDto } from '@/types/auth';
import type { GoogleCredentialResponse, GoogleIdConfiguration } from '@/types/google';

vi.mock('@/services/authService', () => ({
  authService: {
    getGoogleConfig: vi.fn(),
    getGoogleNonce: vi.fn(),
  },
}));

function installMemoryStorage(): Storage {
  const store = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };

  vi.stubGlobal('localStorage', storage);
  Object.defineProperty(window, 'localStorage', { configurable: true, value: storage });
  return storage;
}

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

function makeInvalidCredentialsError(): AxiosError {
  const headers = new AxiosHeaders();
  return new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', undefined, undefined, {
    status: 401,
    statusText: 'Unauthorized',
    headers,
    config: { headers },
    data: { code: 'AUTH_INVALID_CREDENTIALS', message: 'Invalid credentials' },
  });
}

function makeGoogleNonceInvalidError(): AxiosError {
  const headers = new AxiosHeaders();
  return new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', undefined, undefined, {
    status: 401,
    statusText: 'Unauthorized',
    headers,
    config: { headers },
    data: { code: 'AUTH_GOOGLE_NONCE_INVALID', message: 'Invalid Google nonce' },
  });
}

function renderLogin(
  loginMock = vi.fn().mockResolvedValue(SAMPLE_USER),
  state?: unknown,
  loginWithGoogleMock = vi.fn().mockResolvedValue(SAMPLE_USER),
) {
  const authValue: AuthContextValue = {
    user: null,
    loading: false,
    login: loginMock,
    loginWithGoogle: loginWithGoogleMock,
    register: vi.fn(),
    logout: vi.fn(),
    setAuthenticatedUser: vi.fn(),
    refreshUser: vi.fn(),
  };

  render(
    <I18nProvider>
      <PreferencesProvider>
        <NotificationProvider>
          <LoadingProvider>
            <AuthContext.Provider value={authValue}>
              <MemoryRouter initialEntries={[{ pathname: '/login', state }]}>
                <Routes>
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/tracking" element={<div>Tracking Destination</div>} />
                  <Route path="/schedule" element={<div>Schedule Destination</div>} />
                </Routes>
              </MemoryRouter>
            </AuthContext.Provider>
          </LoadingProvider>
        </NotificationProvider>
      </PreferencesProvider>
    </I18nProvider>,
  );

  return { loginMock, loginWithGoogleMock };
}

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const storage = installMemoryStorage();
    storage.setItem(LOCALE_STORAGE_KEY, 'en-US');
    vi.mocked(authService.getGoogleConfig).mockResolvedValue({ enabled: false, clientId: null });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete window.google;
  });

  it('should expose password-manager autofill attributes on email and password fields', () => {
    renderLogin();

    const emailInput = screen.getByLabelText(/Email/i);
    const passwordInput = screen.getByLabelText(/^Password/i);

    expect(emailInput).toHaveAttribute('type', 'email');
    expect(emailInput).toHaveAttribute('autocomplete', 'email');
    expect(emailInput).toHaveAttribute('maxlength', '254');
    expect(passwordInput).toHaveAttribute('autocomplete', 'current-password');

    const footer = screen.getByRole('contentinfo');
    expect(footer).toHaveTextContent(`By Forizi · v${APP_VERSION}`);
    const companyLink = within(footer).getByRole('link', { name: 'Forizi' });
    expect(companyLink).toHaveAttribute('href', 'https://forizi.com.br');
    expect(companyLink).toHaveAttribute('target', '_blank');
    expect(companyLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('should show inline validation errors when submitting empty fields', async () => {
    const user = userEvent.setup();
    const { loginMock } = renderLogin();

    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(screen.getByText('Email is required.')).toBeInTheDocument();
    expect(screen.getByText('Password is required.')).toBeInTheDocument();
    expect(loginMock).not.toHaveBeenCalled();
  });

  it('should login and redirect to safe relative from target', async () => {
    const user = userEvent.setup();
    const loginMock = vi.fn().mockResolvedValue(SAMPLE_USER);
    renderLogin(loginMock, { from: '/schedule' });

    await user.type(screen.getByLabelText(/Email/i), 'dev@forizi.com.br');
    await user.type(screen.getByLabelText(/^Password/i), 'Strong1!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(screen.getByText('Schedule Destination')).toBeInTheDocument();
    });

    expect(loginMock).toHaveBeenCalledWith({
      email: 'dev@forizi.com.br',
      password: 'Strong1!',
    });
  });

  it('should reject unsafe protocol-relative from target and redirect to /tracking', async () => {
    const user = userEvent.setup();
    const loginMock = vi.fn().mockResolvedValue(SAMPLE_USER);
    renderLogin(loginMock, { from: '//evil.example.com' });

    await user.type(screen.getByLabelText(/Email/i), 'dev@forizi.com.br');
    await user.type(screen.getByLabelText(/^Password/i), 'Strong1!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(screen.getByText('Tracking Destination')).toBeInTheDocument();
    });
  });

  it('should display localized error notification on AUTH_INVALID_CREDENTIALS', async () => {
    const user = userEvent.setup();
    const loginMock = vi.fn().mockRejectedValue(makeInvalidCredentialsError());
    renderLogin(loginMock);

    await user.type(screen.getByLabelText(/Email/i), 'dev@forizi.com.br');
    await user.type(screen.getByLabelText(/^Password/i), 'WrongPass1!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(screen.getByText('Invalid email or password.')).toBeInTheDocument();
    });
  });

  it('should hide Google button when Google config is disabled', async () => {
    renderLogin();

    await waitFor(() => {
      expect(authService.getGoogleConfig).toHaveBeenCalledTimes(1);
    });

    expect(screen.queryByTestId('google-signin-button')).not.toBeInTheDocument();
  });

  it('should render Google button when enabled, navigate to /tracking on login, and show error after retry', async () => {
    let gsiCallback: ((response: GoogleCredentialResponse) => void) | null = null;
    window.google = {
      accounts: {
        id: {
          initialize: vi.fn((config: GoogleIdConfiguration) => {
            gsiCallback = config.callback;
          }),
          renderButton: vi.fn((parent: HTMLElement) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.textContent = 'Continue with Google';
            parent.appendChild(btn);
          }),
        },
      },
    };

    vi.mocked(authService.getGoogleConfig).mockResolvedValue({
      enabled: true,
      clientId: 'google-client-id',
    });
    vi.mocked(authService.getGoogleNonce)
      .mockResolvedValueOnce({ nonce: 'nonce-1', clientId: 'google-client-id' })
      .mockResolvedValueOnce({ nonce: 'nonce-2', clientId: 'google-client-id' })
      .mockResolvedValueOnce({ nonce: 'nonce-3', clientId: 'google-client-id' });

    const loginWithGoogleMock = vi
      .fn()
      .mockRejectedValueOnce(makeGoogleNonceInvalidError())
      .mockResolvedValueOnce(SAMPLE_USER);

    renderLogin(vi.fn(), undefined, loginWithGoogleMock);

    await waitFor(() => {
      expect(screen.getByTestId('google-signin-button')).toBeInTheDocument();
      expect(screen.getByText('or')).toBeInTheDocument();
      expect(gsiCallback).not.toBeNull();
    });

    // First failure reports localized error immediately and refreshes nonce
    await act(async () => {
      gsiCallback?.({ credential: 'cred-1' });
    });

    await waitFor(() => {
      expect(authService.getGoogleNonce).toHaveBeenCalledTimes(2);
      expect(
        screen.getByText('Google security verification failed. Please try again.'),
      ).toBeInTheDocument();
    });

    // Subsequent successful Google login navigates to /tracking
    await act(async () => {
      gsiCallback?.({ credential: 'cred-2' });
    });

    await waitFor(() => {
      expect(screen.getByText('Tracking Destination')).toBeInTheDocument();
    });

    expect(loginWithGoogleMock).toHaveBeenLastCalledWith({
      credential: 'cred-2',
      locale: 'en-US',
    });
  });
});
