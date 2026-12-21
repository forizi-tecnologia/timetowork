import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HAS_LOGGED_IN_STORAGE_KEY } from '@/utils/authStorage';
import { I18nProvider, LOCALE_STORAGE_KEY } from '@/contexts/I18nContext';
import { LoadingProvider } from '@/contexts/LoadingContext';
import { NotificationProvider } from '@/contexts/NotificationContext';
import { PreferencesProvider } from '@/contexts/PreferencesContext';
import { AuthContext, type AuthContextValue } from '@/hooks/useAuth';
import { AppRoutes } from '@/router/AppRouter';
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

vi.mock('@/pages/DashboardPage', () => ({
  DashboardPage: () => <div>Dashboard Protected Page</div>,
}));

vi.mock('@/pages/SchedulePage', () => ({
  SchedulePage: () => <div>Schedule Protected Page</div>,
}));

vi.mock('@/pages/ReportsPage', () => ({
  ReportsPage: () => <div>Reports Protected Page</div>,
}));

vi.mock('@/pages/auth/ProfilePage', () => ({
  ProfilePage: () => <div>Profile Protected Page</div>,
}));

vi.mock('@/pages/AdminPage', () => ({
  AdminPage: () => <div>Admin Protected Page</div>,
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

const ADMIN_USER: UserDto = {
  ...SAMPLE_USER,
  id: 'admin-1',
  rules: 1,
};

function renderRoutes(
  initialEntry: string | { pathname: string; state?: unknown },
  authState: Partial<AuthContextValue>,
) {
  const authValue: AuthContextValue = {
    user: null,
    loading: false,
    login: vi.fn(),
    loginWithGoogle: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    setAuthenticatedUser: vi.fn(),
    refreshUser: vi.fn(),
    ...authState,
  };

  return render(
    <I18nProvider>
      <PreferencesProvider>
        <NotificationProvider>
          <LoadingProvider>
            <AuthContext.Provider value={authValue}>
              <MemoryRouter initialEntries={[initialEntry]}>
                <AppRoutes />
              </MemoryRouter>
            </AuthContext.Provider>
          </LoadingProvider>
        </NotificationProvider>
      </PreferencesProvider>
    </I18nProvider>,
  );
}

describe('AppRouter route guards', () => {
  beforeEach(() => {
    const storage = installMemoryStorage();
    storage.setItem(LOCALE_STORAGE_KEY, 'en-US');
    vi.stubGlobal('scrollTo', vi.fn());
    Object.defineProperty(window, 'scrollTo', { configurable: true, value: vi.fn() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should show loading indicator while auth session is bootstrapping', () => {
    renderRoutes('/tracking', { loading: true, user: null });

    expect(screen.getAllByText('Checking session...').length).toBeGreaterThan(0);
  });

  it('should redirect unauthenticated users from /tracking to /login', () => {
    renderRoutes('/tracking', { loading: false, user: null });

    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });

  it('should redirect unauthenticated users from /schedule and /profile to /login', () => {
    renderRoutes('/schedule', { loading: false, user: null });

    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();

    renderRoutes('/profile', { loading: false, user: null });

    expect(screen.getAllByRole('heading', { name: 'Welcome back' }).length).toBeGreaterThan(0);
  });

  it('should allow authenticated users to access /tracking and /profile inside AppShell', () => {
    renderRoutes('/tracking', { loading: false, user: SAMPLE_USER });

    expect(screen.getByText('Dashboard Protected Page')).toBeInTheDocument();

    renderRoutes('/profile', { loading: false, user: SAMPLE_USER });

    expect(screen.getByText('Profile Protected Page')).toBeInTheDocument();
  });

  it('should scroll to top (0, 0) on initial render and on route navigation', async () => {
    const user = userEvent.setup();
    renderRoutes('/login', { loading: false, user: null });

    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
    vi.mocked(window.scrollTo).mockClear();

    await user.click(screen.getByRole('link', { name: 'Forgot password?' }));

    expect(screen.getByRole('heading', { name: 'Recover password' })).toBeInTheDocument();
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('should redirect authenticated users away from /login and /register to /tracking', () => {
    renderRoutes('/login', { loading: false, user: SAMPLE_USER });
    expect(screen.getByText('Dashboard Protected Page')).toBeInTheDocument();

    renderRoutes('/register', { loading: false, user: SAMPLE_USER });
    expect(screen.getAllByText('Dashboard Protected Page').length).toBeGreaterThan(0);
  });

  it('should allow public access to /, /privacy, /terms, and /forgot-password', () => {
    renderRoutes('/privacy', { loading: false, user: null });
    expect(screen.getByRole('heading', { name: 'Privacy Policy' })).toBeInTheDocument();

    renderRoutes('/terms', { loading: false, user: null });
    expect(screen.getByRole('heading', { name: 'Terms of Use' })).toBeInTheDocument();

    renderRoutes('/forgot-password', { loading: false, user: null });
    expect(screen.getByRole('heading', { name: 'Recover password' })).toBeInTheDocument();
  });

  it('should redirect unauthenticated and non-admin users from /admin and allow admin users', () => {
    renderRoutes('/admin', { loading: false, user: null });
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();

    renderRoutes('/admin', { loading: false, user: SAMPLE_USER });
    expect(screen.getByText('Dashboard Protected Page')).toBeInTheDocument();

    renderRoutes('/admin', { loading: false, user: ADMIN_USER });
    expect(screen.getByText('Admin Protected Page')).toBeInTheDocument();
  });

  it('should redirect authenticated users from / directly to /tracking and wait during standalone PWA session bootstrap', () => {
    renderRoutes('/', { loading: false, user: SAMPLE_USER });
    expect(screen.getByText('Dashboard Protected Page')).toBeInTheDocument();

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === '(display-mode: standalone)',
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    renderRoutes('/', { loading: true, user: null });
    expect(screen.getAllByText('Checking session...').length).toBeGreaterThan(0);
  });

  it('should redirect returning unauthenticated users from / to /login unless showLanding is set', () => {
    window.localStorage.setItem(HAS_LOGGED_IN_STORAGE_KEY, 'true');

    renderRoutes('/', { loading: false, user: null });
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();

    renderRoutes({ pathname: '/', state: { showLanding: true } }, { loading: false, user: null });
    expect(
      screen.getByRole('heading', { name: /Know your exact finish time/i }),
    ).toBeInTheDocument();
  });
});
