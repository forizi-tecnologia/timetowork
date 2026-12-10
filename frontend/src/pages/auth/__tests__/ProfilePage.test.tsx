import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider, LOCALE_STORAGE_KEY } from '@/contexts/I18nContext';
import { LoadingProvider } from '@/contexts/LoadingContext';
import { NotificationProvider } from '@/contexts/NotificationContext';
import { PreferencesProvider } from '@/contexts/PreferencesContext';
import { AuthContext, type AuthContextValue } from '@/hooks/useAuth';
import { ProfilePage } from '@/pages/auth/ProfilePage';
import { authService } from '@/services/authService';
import type { SupportedLocale, UserDto } from '@/types/auth';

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
    updateProfile: vi.fn(),
    changePassword: vi.fn(),
    deleteAccount: vi.fn(),
  },
}));

const SAMPLE_USER: UserDto = {
  id: 'user-1',
  email: 'alice@example.com',
  name: 'Alice Silva',
  rules: 0,
  createdAt: '2026-12-01T10:00:00.000Z',
  lastLoginAt: null,
};

function renderProfilePage(locale: SupportedLocale = 'en-US') {
  const storage = installMemoryStorage();
  storage.setItem(LOCALE_STORAGE_KEY, locale);

  const setAuthenticatedUser = vi.fn();
  const authValue: AuthContextValue = {
    user: SAMPLE_USER,
    loading: false,
    login: vi.fn(),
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
              <MemoryRouter initialEntries={['/profile']}>
                <Routes>
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route path="/" element={<div>Landing Destination</div>} />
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

describe('ProfilePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should display read-only email and update profile name', async () => {
    const user = userEvent.setup();
    const updatedUser: UserDto = { ...SAMPLE_USER, name: 'Alice Costa' };
    vi.mocked(authService.updateProfile).mockResolvedValue(updatedUser);

    const { setAuthenticatedUser } = renderProfilePage('en-US');

    const emailInput = screen.getByLabelText('Email');
    expect(emailInput).toBeDisabled();
    expect(emailInput).toHaveValue('alice@example.com');

    const nameInput = screen.getByLabelText(/^Name/i);
    expect(nameInput).toHaveValue('Alice Silva');

    await user.clear(nameInput);
    await user.click(screen.getByRole('button', { name: 'Save name' }));
    expect(screen.getByText('Full name is required.')).toBeInTheDocument();
    expect(authService.updateProfile).not.toHaveBeenCalled();

    await user.type(nameInput, '  Alice Costa  ');
    await user.click(screen.getByRole('button', { name: 'Save name' }));

    await waitFor(() => {
      expect(authService.updateProfile).toHaveBeenCalledWith({ name: 'Alice Costa' });
    });
    expect(setAuthenticatedUser).toHaveBeenCalledWith(updatedUser);
    expect(screen.getByText('Profile updated.')).toBeInTheDocument();
  });

  it('should validate and update password with two fields and reset inputs', async () => {
    const user = userEvent.setup();
    vi.mocked(authService.changePassword).mockResolvedValue(SAMPLE_USER);

    const { setAuthenticatedUser } = renderProfilePage('en-US');

    const newPasswordInput = screen.getByLabelText(/^New password/i);
    const confirmPasswordInput = screen.getByLabelText(/^Confirm new password/i);

    await user.type(newPasswordInput, 'NewStrong1!');
    await user.type(confirmPasswordInput, 'Mismatch1!');
    await user.click(screen.getByRole('button', { name: 'Update password' }));

    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument();
    expect(authService.changePassword).not.toHaveBeenCalled();

    await user.clear(confirmPasswordInput);
    await user.type(confirmPasswordInput, 'NewStrong1!');
    await user.click(screen.getByRole('button', { name: 'Update password' }));

    await waitFor(() => {
      expect(authService.changePassword).toHaveBeenCalledWith({
        password: 'NewStrong1!',
        confirmPassword: 'NewStrong1!',
      });
    });

    expect(setAuthenticatedUser).toHaveBeenCalledWith(SAMPLE_USER);
    expect(newPasswordInput).toHaveValue('');
    expect(confirmPasswordInput).toHaveValue('');
    expect(screen.getByText('Password updated.')).toBeInTheDocument();
  });

  it('should require typing "confirm" before deleting account in en-US and redirect to /', async () => {
    const user = userEvent.setup();
    vi.mocked(authService.deleteAccount).mockResolvedValue(undefined);

    const { setAuthenticatedUser } = renderProfilePage('en-US');

    await user.click(screen.getByRole('button', { name: 'Delete account' }));

    const confirmButton = screen.getByRole('button', { name: 'Delete my account' });
    expect(confirmButton).toBeDisabled();

    const confirmInput = screen.getByPlaceholderText('confirm');
    await user.type(confirmInput, 'wrong');
    expect(confirmButton).toBeDisabled();

    await user.clear(confirmInput);
    await user.type(confirmInput, 'confirm');
    expect(confirmButton).toBeEnabled();

    await user.click(confirmButton);

    await waitFor(() => {
      expect(screen.getByText('Landing Destination')).toBeInTheDocument();
    });

    expect(authService.deleteAccount).toHaveBeenCalledWith({ confirmation: 'confirm' });
    expect(setAuthenticatedUser).toHaveBeenCalledWith(null);
    expect(screen.getByText('Your account has been permanently deleted.')).toBeInTheDocument();
  });

  it('should require typing "confirmo" before deleting account in pt-BR', async () => {
    const user = userEvent.setup();
    vi.mocked(authService.deleteAccount).mockResolvedValue(undefined);

    const { setAuthenticatedUser } = renderProfilePage('pt-BR');

    await user.click(screen.getByRole('button', { name: 'Excluir conta' }));

    const confirmButton = screen.getByRole('button', { name: 'Excluir minha conta' });
    expect(confirmButton).toBeDisabled();

    const confirmInput = screen.getByPlaceholderText('confirmo');
    await user.type(confirmInput, 'confirm');
    expect(confirmButton).toBeDisabled();

    await user.clear(confirmInput);
    await user.type(confirmInput, 'confirmo');
    expect(confirmButton).toBeEnabled();

    await user.click(confirmButton);

    await waitFor(() => {
      expect(screen.getByText('Landing Destination')).toBeInTheDocument();
    });

    expect(authService.deleteAccount).toHaveBeenCalledWith({ confirmation: 'confirmo' });
    expect(setAuthenticatedUser).toHaveBeenCalledWith(null);
    expect(screen.getByText('Sua conta foi excluída definitivamente.')).toBeInTheDocument();
  });
});
