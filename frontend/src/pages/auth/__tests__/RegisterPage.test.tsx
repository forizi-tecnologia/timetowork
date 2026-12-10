import { render, screen, waitFor, within } from '@testing-library/react';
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
import { RegisterPage } from '@/pages/auth/RegisterPage';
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

const SAMPLE_USER: UserDto = {
  id: 'user-1',
  email: 'dev@forizi.com.br',
  name: 'Dev User',
  rules: 0,
  createdAt: '2026-12-01T10:00:00.000Z',
  lastLoginAt: null,
};

function makeEmailInUseError(): AxiosError {
  const headers = new AxiosHeaders();
  return new AxiosError('Conflict', 'ERR_BAD_REQUEST', undefined, undefined, {
    status: 409,
    statusText: 'Conflict',
    headers,
    config: { headers },
    data: { code: 'AUTH_EMAIL_IN_USE', message: 'Email already exists' },
  });
}

function renderRegister(registerMock = vi.fn().mockResolvedValue(SAMPLE_USER)) {
  const authValue: AuthContextValue = {
    user: null,
    loading: false,
    login: vi.fn(),
    register: registerMock,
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
              <MemoryRouter initialEntries={['/register']}>
                <Routes>
                  <Route path="/register" element={<RegisterPage />} />
                  <Route path="/tracking" element={<div>Tracking Destination</div>} />
                </Routes>
              </MemoryRouter>
            </AuthContext.Provider>
          </LoadingProvider>
        </NotificationProvider>
      </PreferencesProvider>
    </I18nProvider>,
  );

  return { registerMock };
}

describe('RegisterPage', () => {
  beforeEach(() => {
    const storage = installMemoryStorage();
    storage.setItem(LOCALE_STORAGE_KEY, 'en-US');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should render password checklist, terms links, and block submission without terms acceptance', async () => {
    const user = userEvent.setup();
    const { registerMock } = renderRegister();

    expect(screen.getByRole('link', { name: 'Terms of Use' })).toHaveAttribute('href', '/terms');
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy');

    const footer = screen.getByRole('contentinfo');
    expect(footer).toHaveTextContent(`By Forizi · v${APP_VERSION}`);
    const companyLink = within(footer).getByRole('link', { name: 'Forizi' });
    expect(companyLink).toHaveAttribute('href', 'https://forizi.com.br');
    expect(companyLink).toHaveAttribute('target', '_blank');
    expect(companyLink).toHaveAttribute('rel', 'noopener noreferrer');

    await user.type(screen.getByLabelText(/^Name/i), 'Dev User');
    await user.type(screen.getByLabelText(/Email/i), 'dev@forizi.com.br');
    await user.type(screen.getByLabelText(/^Password/i), 'Strong1!');
    await user.type(screen.getByLabelText(/Confirm password/i), 'Strong1!');

    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(
      screen.getAllByText('You must accept the Terms of Use and Privacy Policy to continue.').length,
    ).toBeGreaterThan(0);
    expect(registerMock).not.toHaveBeenCalled();
  });

  it('should register user and navigate to /tracking when valid', async () => {
    const user = userEvent.setup();
    const registerMock = vi.fn().mockResolvedValue(SAMPLE_USER);
    renderRegister(registerMock);

    await user.type(screen.getByLabelText(/^Name/i), 'Dev User');
    await user.type(screen.getByLabelText(/Email/i), 'dev@forizi.com.br');
    await user.type(screen.getByLabelText(/^Password/i), 'Strong1!');
    await user.type(screen.getByLabelText(/Confirm password/i), 'Strong1!');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => {
      expect(screen.getByText('Tracking Destination')).toBeInTheDocument();
    });

    expect(registerMock).toHaveBeenCalledWith({
      name: 'Dev User',
      email: 'dev@forizi.com.br',
      password: 'Strong1!',
      confirmPassword: 'Strong1!',
      acceptedTerms: true,
      locale: 'en-US',
    });
  });

  it('should display localized error notification on AUTH_EMAIL_IN_USE', async () => {
    const user = userEvent.setup();
    const registerMock = vi.fn().mockRejectedValue(makeEmailInUseError());
    renderRegister(registerMock);

    await user.type(screen.getByLabelText(/^Name/i), 'Dev User');
    await user.type(screen.getByLabelText(/Email/i), 'dev@forizi.com.br');
    await user.type(screen.getByLabelText(/^Password/i), 'Strong1!');
    await user.type(screen.getByLabelText(/Confirm password/i), 'Strong1!');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => {
      expect(screen.getByText('An account with this email already exists.')).toBeInTheDocument();
    });
  });
});
