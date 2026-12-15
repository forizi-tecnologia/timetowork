import { act, render, screen, waitFor } from '@testing-library/react';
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
import type { GoogleCredentialResponse, GoogleIdConfiguration } from '@/types/google';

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
    loginWithGoogle: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    forgotPassword: vi.fn(),
    validateResetToken: vi.fn(),
    resetPassword: vi.fn(),
    updateProfile: vi.fn(),
    changePassword: vi.fn(),
    deleteAccount: vi.fn(),
    getGoogleConfig: vi.fn(),
    getGoogleNonce: vi.fn(),
    previewGoogleLink: vi.fn(),
    linkGoogle: vi.fn(),
    unlinkGoogle: vi.fn(),
  },
}));

const SAMPLE_USER: UserDto = {
  id: 'user-1',
  email: 'alice@example.com',
  secondaryEmail: null,
  hasPassword: true,
  googleLinked: false,
  googleEmail: null,
  name: 'Alice Silva',
  rules: 0,
  createdAt: '2026-12-01T10:00:00.000Z',
  lastLoginAt: null,
};

function renderProfilePage(
  locale: SupportedLocale = 'en-US',
  userOverride: UserDto = SAMPLE_USER,
) {
  const storage = installMemoryStorage();
  storage.setItem(LOCALE_STORAGE_KEY, locale);

  const setAuthenticatedUser = vi.fn();
  const authValue: AuthContextValue = {
    user: userOverride,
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
              <MemoryRouter initialEntries={['/profile']}>
                <Routes>
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route path="/terms" element={<div>Terms Destination</div>} />
                  <Route path="/privacy" element={<div>Privacy Destination</div>} />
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
    vi.mocked(authService.getGoogleConfig).mockResolvedValue({ enabled: false, clientId: null });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete window.google;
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

  it('should render secondary email input when user has a secondary email', () => {
    renderProfilePage('en-US', {
      ...SAMPLE_USER,
      email: 'alice.google@gmail.com',
      secondaryEmail: 'alice@example.com',
      googleLinked: true,
      googleEmail: 'alice.google@gmail.com',
    });

    const secondaryInput = screen.getByLabelText('Secondary email');
    expect(secondaryInput).toBeDisabled();
    expect(secondaryInput).toHaveValue('alice@example.com');
    expect(
      screen.getByText('Your previous email remains valid for password sign-in and password reset.'),
    ).toBeInTheDocument();
  });

  it('should handle previewGoogleLink with emailWillChange confirm dialog cancel and confirm flows', async () => {
    const user = userEvent.setup();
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
      .mockResolvedValueOnce({ nonce: 'nonce-2', clientId: 'google-client-id' });
    vi.mocked(authService.previewGoogleLink).mockResolvedValue({
      googleEmail: 'alice.google@gmail.com',
      emailWillChange: true,
      currentEmail: 'alice@example.com',
    });

    const linkedUser: UserDto = {
      ...SAMPLE_USER,
      email: 'alice.google@gmail.com',
      secondaryEmail: 'alice@example.com',
      googleLinked: true,
      googleEmail: 'alice.google@gmail.com',
    };
    vi.mocked(authService.linkGoogle).mockResolvedValue(linkedUser);

    const { setAuthenticatedUser } = renderProfilePage('en-US');

    await waitFor(() => {
      expect(screen.getByTestId('profile-google-link-button')).toBeInTheDocument();
    });

    await act(async () => {
      gsiCallback?.({ credential: 'google-link-jwt' });
    });

    await waitFor(() => {
      expect(screen.getByText('Update primary email?')).toBeInTheDocument();
    });
    expect(
      screen.getByText(/Connecting alice\.google@gmail\.com will set it as your primary account email/),
    ).toBeInTheDocument();

    // Cancel does not call linkGoogle and refreshes nonce
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(authService.linkGoogle).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(authService.getGoogleNonce).toHaveBeenCalledTimes(2);
    });

    // Trigger again and confirm
    await act(async () => {
      gsiCallback?.({ credential: 'google-link-jwt-2' });
    });

    await waitFor(() => {
      expect(screen.getByText('Update primary email?')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Connect Google' }));

    await waitFor(() => {
      expect(authService.linkGoogle).toHaveBeenCalledWith({
        credential: 'google-link-jwt-2',
        locale: 'en-US',
      });
    });

    expect(setAuthenticatedUser).toHaveBeenCalledWith(linkedUser);
    expect(screen.getByText('Google account connected.')).toBeInTheDocument();
  });

  it('should link Google directly when previewGoogleLink returns emailWillChange=false', async () => {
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
    vi.mocked(authService.getGoogleNonce).mockResolvedValue({
      nonce: 'nonce-1',
      clientId: 'google-client-id',
    });
    vi.mocked(authService.previewGoogleLink).mockResolvedValue({
      googleEmail: 'alice@example.com',
      emailWillChange: false,
      currentEmail: 'alice@example.com',
    });

    const linkedUser: UserDto = {
      ...SAMPLE_USER,
      googleLinked: true,
      googleEmail: 'alice@example.com',
    };
    vi.mocked(authService.linkGoogle).mockResolvedValue(linkedUser);

    const { setAuthenticatedUser } = renderProfilePage('en-US');

    await waitFor(() => {
      expect(screen.getByTestId('profile-google-link-button')).toBeInTheDocument();
    });

    await act(async () => {
      gsiCallback?.({ credential: 'same-email-jwt' });
    });

    await waitFor(() => {
      expect(authService.linkGoogle).toHaveBeenCalledWith({
        credential: 'same-email-jwt',
        locale: 'en-US',
      });
    });
    expect(screen.queryByText('Update primary email?')).not.toBeInTheDocument();
    expect(setAuthenticatedUser).toHaveBeenCalledWith(linkedUser);
    expect(screen.getByText('Google account connected.')).toBeInTheDocument();
  });

  it('should confirm and disconnect Google when user has a password', async () => {
    const user = userEvent.setup();
    const unlinkedUser: UserDto = {
      ...SAMPLE_USER,
      email: 'alice.google@gmail.com',
      secondaryEmail: 'alice@example.com',
      googleLinked: false,
      googleEmail: null,
    };
    vi.mocked(authService.unlinkGoogle).mockResolvedValue(unlinkedUser);

    const { setAuthenticatedUser } = renderProfilePage('en-US', {
      ...SAMPLE_USER,
      email: 'alice.google@gmail.com',
      secondaryEmail: 'alice@example.com',
      hasPassword: true,
      googleLinked: true,
      googleEmail: 'alice.google@gmail.com',
    });

    expect(screen.getByText('alice.google@gmail.com')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Disconnect Google' }));
    expect(screen.getByText('Disconnect Google account?')).toBeInTheDocument();
    expect(
      screen.getByText(/Your primary email will not revert to your secondary email/),
    ).toBeInTheDocument();

    const confirmButtons = screen.getAllByRole('button', { name: 'Disconnect Google' });
    await user.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(authService.unlinkGoogle).toHaveBeenCalledWith({ locale: 'en-US' });
    });

    expect(setAuthenticatedUser).toHaveBeenCalledWith(unlinkedUser);
    expect(screen.getByText('Google account disconnected.')).toBeInTheDocument();
  });

  it('should block unlink with warning and show Set Password copy when hasPassword is false', async () => {
    const user = userEvent.setup();
    const passwordSetUser: UserDto = {
      ...SAMPLE_USER,
      hasPassword: true,
      googleLinked: true,
      googleEmail: 'alice@example.com',
    };
    vi.mocked(authService.changePassword).mockResolvedValue(passwordSetUser);

    const { setAuthenticatedUser } = renderProfilePage('en-US', {
      ...SAMPLE_USER,
      hasPassword: false,
      googleLinked: true,
      googleEmail: 'alice@example.com',
    });

    expect(
      screen.getByText('Set a password below before disconnecting your Google account.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Set Password' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Disconnect Google' }));
    expect(screen.queryByText('Disconnect Google account?')).not.toBeInTheDocument();
    expect(authService.unlinkGoogle).not.toHaveBeenCalled();
    expect(
      screen.getByText('Set a password before disconnecting your Google account.'),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^New password/i), 'NewStrong1!');
    await user.type(screen.getByLabelText(/^Confirm new password/i), 'NewStrong1!');
    await user.click(screen.getByRole('button', { name: 'Set password' }));

    await waitFor(() => {
      expect(authService.changePassword).toHaveBeenCalledWith({
        password: 'NewStrong1!',
        confirmPassword: 'NewStrong1!',
      });
    });

    expect(setAuthenticatedUser).toHaveBeenCalledWith(passwordSetUser);
    expect(screen.getByText('Password set.')).toBeInTheDocument();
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

  it('should navigate to Terms of Use and Privacy Policy from profile legal buttons', async () => {
    const user = userEvent.setup();
    renderProfilePage('pt-BR');

    await user.click(screen.getByRole('button', { name: 'Termos de Uso' }));
    expect(screen.getByText('Terms Destination')).toBeInTheDocument();

    renderProfilePage('en-US');

    await user.click(screen.getByRole('button', { name: 'Privacy Policy' }));
    expect(screen.getByText('Privacy Destination')).toBeInTheDocument();
  });
});
