import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider, LOCALE_STORAGE_KEY } from '@/contexts/I18nContext';
import { LoadingProvider } from '@/contexts/LoadingContext';
import { NotificationProvider } from '@/contexts/NotificationContext';
import { PreferencesProvider } from '@/contexts/PreferencesContext';
import { AuthContext, type AuthContextValue } from '@/hooks/useAuth';
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage';
import { authService } from '@/services/authService';
import type { UserDto } from '@/types/auth';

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

vi.mock('@/services/authService', () => ({
  authService: {
    getMe: vi.fn(),
    login: vi.fn(),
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

function renderResetPassword(initialEntry: string) {
  const setAuthenticatedUser = vi.fn();
  const authValue: AuthContextValue = {
    user: null,
    loading: false,
    login: vi.fn(),
    loginWithGoogle: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    setAuthenticatedUser,
    refreshUser: vi.fn(),
  };

  render(
    <I18nProvider>
      <PreferencesProvider>
        <NotificationProvider>
          <LoadingProvider>
            <AuthContext.Provider value={authValue}>
              <MemoryRouter initialEntries={[initialEntry]}>
                <Routes>
                  <Route path="/reset-password" element={<ResetPasswordPage />} />
                  <Route path="/tracking" element={<div>Tracking Destination</div>} />
                </Routes>
              </MemoryRouter>
            </AuthContext.Provider>
          </LoadingProvider>
        </NotificationProvider>
      </PreferencesProvider>
    </I18nProvider>,
  );

  return { setAuthenticatedUser };
}

describe('ResetPasswordPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const storage = installMemoryStorage();
    storage.setItem(LOCALE_STORAGE_KEY, 'en-US');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should render invalid state immediately when token query param is missing', () => {
    renderResetPassword('/reset-password');

    expect(screen.getByText('Invalid or expired reset link')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Request a new reset link' })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
    expect(authService.validateResetToken).not.toHaveBeenCalled();
  });

  it('should render invalid state when validateResetToken returns false', async () => {
    vi.mocked(authService.validateResetToken).mockResolvedValue({ valid: false });
    renderResetPassword('/reset-password?token=expired-token');

    await waitFor(() => {
      expect(screen.getByText('Invalid or expired reset link')).toBeInTheDocument();
    });
  });

  it('should validate token, reset password, set authenticated user, and redirect to /tracking', async () => {
    const user = userEvent.setup();
    vi.mocked(authService.validateResetToken).mockResolvedValue({ valid: true });
    vi.mocked(authService.resetPassword).mockResolvedValue(SAMPLE_USER);

    const { setAuthenticatedUser } = renderResetPassword('/reset-password?token=valid-token');

    await waitFor(() => {
      expect(screen.getByLabelText(/^New password/i)).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/^New password/i), 'NewStrong1!');
    await user.type(screen.getByLabelText(/Confirm new password/i), 'NewStrong1!');
    await user.click(screen.getByRole('button', { name: 'Reset password' }));

    await waitFor(() => {
      expect(screen.getByText('Tracking Destination')).toBeInTheDocument();
    });

    expect(authService.resetPassword).toHaveBeenCalledWith({
      token: 'valid-token',
      password: 'NewStrong1!',
      confirmPassword: 'NewStrong1!',
    });
    expect(setAuthenticatedUser).toHaveBeenCalledWith(SAMPLE_USER);
  });
});
