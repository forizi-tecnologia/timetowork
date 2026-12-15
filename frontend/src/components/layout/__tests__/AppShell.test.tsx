import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_VERSION } from '@/config/appInfo';
import { I18nProvider, LOCALE_STORAGE_KEY } from '@/contexts/I18nContext';
import { NotificationProvider } from '@/contexts/NotificationContext';
import { PreferencesProvider } from '@/contexts/PreferencesContext';
import { AuthContext, type AuthContextValue } from '@/hooks/useAuth';
import type { UserDto } from '@/types/auth';
import { AppShell } from '../AppShell';

const MOCK_USER: UserDto = {
  id: 'user-1',
  name: 'Alice Silva',
  email: 'alice@example.com',
  secondaryEmail: null,
  hasPassword: true,
  googleLinked: false,
  googleEmail: null,
  rules: 0,
  createdAt: '2026-12-01T10:00:00.000Z',
  lastLoginAt: null,
};

const ADMIN_USER: UserDto = {
  ...MOCK_USER,
  id: 'admin-1',
  rules: 1,
};

function makeAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user: MOCK_USER,
    loading: false,
    login: vi.fn(),
    loginWithGoogle: vi.fn(),
    register: vi.fn(),
    logout: vi.fn().mockResolvedValue(undefined),
    setAuthenticatedUser: vi.fn(),
    refreshUser: vi.fn().mockResolvedValue(MOCK_USER),
    ...overrides,
  };
}

function renderAppShell(authValue: AuthContextValue = makeAuthValue()) {
  return render(
    <I18nProvider>
      <PreferencesProvider>
        <NotificationProvider>
          <AuthContext.Provider value={authValue}>
            <MemoryRouter initialEntries={['/tracking']}>
              <Routes>
                <Route
                  path="/tracking"
                  element={
                    <AppShell>
                      <div>Dashboard Content</div>
                    </AppShell>
                  }
                />
                <Route path="/login" element={<div>Login Page</div>} />
              </Routes>
            </MemoryRouter>
          </AuthContext.Provider>
        </NotificationProvider>
      </PreferencesProvider>
    </I18nProvider>,
  );
}

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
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
}

describe('AppShell', () => {
  let storage: Storage;

  beforeEach(() => {
    storage = createMemoryStorage();
    vi.stubGlobal('localStorage', storage);
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: storage,
    });
    storage.setItem(LOCALE_STORAGE_KEY, 'en-US');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should render primary navigation links, sidebar language/theme toggles, logo image, first-name profile link, and sign out', () => {
    const { container } = renderAppShell();

    expect(screen.getAllByText('Time to Work').length).toBeGreaterThanOrEqual(1);
    expect(container.querySelector('img[src="/logo.png"]')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Time Tracking' })).toHaveAttribute('href', '/tracking');
    expect(screen.getByRole('link', { name: 'Work Schedule' })).toHaveAttribute('href', '/schedule');
    expect(screen.getByRole('link', { name: 'Reports' })).toHaveAttribute('href', '/reports');
    expect(screen.getAllByRole('button', { name: 'Language' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Switch to light theme' })).toHaveLength(2);
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.queryByText('Alice Silva')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open profile settings' })).toHaveAttribute(
      'href',
      '/profile',
    );
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    expect(screen.getByText('Dashboard Content')).toBeInTheDocument();

    const footer = screen.getByRole('contentinfo');
    expect(footer).toHaveTextContent(`By Forizi v${APP_VERSION}`);
    const companyLink = within(footer).getByRole('link', { name: 'Forizi' });
    expect(companyLink).toHaveAttribute('href', 'https://forizi.com.br');
    expect(companyLink).toHaveAttribute('target', '_blank');
    expect(companyLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('should render first-name profile link and sign out inside the mobile menu drawer', async () => {
    const user = userEvent.setup();
    renderAppShell();

    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));

    const profileLinks = screen.getAllByRole('link', { name: 'Open profile settings' });
    expect(profileLinks).toHaveLength(2);
    expect(profileLinks[1]).toHaveAttribute('href', '/profile');
    expect(screen.getAllByText('Alice')).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Sign out' })).toHaveLength(2);
  });

  it('should switch language between EN-US and PT-BR from the circular flag menu', async () => {
    const user = userEvent.setup();
    renderAppShell();

    await user.click(screen.getAllByRole('button', { name: 'Language' })[0]);
    await user.click(screen.getByRole('menuitemradio', { name: 'Português (BR)' }));

    expect(screen.getByRole('link', { name: 'Registro de Ponto' })).toHaveAttribute(
      'href',
      '/tracking',
    );
    expect(screen.getByRole('link', { name: 'Jornada' })).toHaveAttribute('href', '/schedule');
    expect(screen.getByRole('link', { name: 'Relatórios' })).toHaveAttribute('href', '/reports');
    expect(screen.getByRole('button', { name: 'Sair' })).toBeInTheDocument();
  });

  it('should call logout, show notification, and navigate to /login on Sign out', async () => {
    const user = userEvent.setup();
    const logoutMock = vi.fn().mockResolvedValue(undefined);
    renderAppShell(makeAuthValue({ logout: logoutMock }));

    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    await waitFor(() => {
      expect(logoutMock).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByText('Signed out.')).toBeInTheDocument();
    expect(screen.getByText('Login Page')).toBeInTheDocument();
  });

  it('should hide Admin navigation link for non-admin users and show it in desktop and mobile nav for admins', async () => {
    const user = userEvent.setup();
    const { unmount } = renderAppShell(makeAuthValue({ user: MOCK_USER }));

    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
    unmount();

    renderAppShell(makeAuthValue({ user: ADMIN_USER }));

    const desktopAdminLink = screen.getByRole('link', { name: 'Admin' });
    expect(desktopAdminLink).toHaveAttribute('href', '/admin');

    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));

    const adminLinks = screen.getAllByRole('link', { name: 'Admin' });
    expect(adminLinks).toHaveLength(2);
    expect(adminLinks[1]).toHaveAttribute('href', '/admin');
  });
});
