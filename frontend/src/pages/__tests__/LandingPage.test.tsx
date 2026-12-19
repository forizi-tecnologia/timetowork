import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_VERSION } from '@/config/appInfo';
import { I18nProvider, LOCALE_STORAGE_KEY } from '@/contexts/I18nContext';
import { PreferencesProvider } from '@/contexts/PreferencesContext';
import { AuthContext, type AuthContextValue } from '@/hooks/useAuth';
import { LandingPage } from '@/pages/LandingPage';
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
  secondaryEmail: null,
  hasPassword: true,
  googleLinked: false,
  googleEmail: null,
  name: 'Dev User',
  rules: 0,
  createdAt: '2026-12-01T10:00:00.000Z',
  lastLoginAt: null,
};

function makeAuthValue(user: UserDto | null = null): AuthContextValue {
  return {
    user,
    loading: false,
    login: vi.fn(),
    loginWithGoogle: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    setAuthenticatedUser: vi.fn(),
    refreshUser: vi.fn(),
  };
}

function renderLanding(user: UserDto | null = null) {
  return render(
    <I18nProvider>
      <PreferencesProvider>
        <AuthContext.Provider value={makeAuthValue(user)}>
          <MemoryRouter initialEntries={['/']}>
            <LandingPage />
          </MemoryRouter>
        </AuthContext.Provider>
      </PreferencesProvider>
    </I18nProvider>,
  );
}

describe('LandingPage', () => {
  beforeEach(() => {
    const storage = installMemoryStorage();
    storage.setItem(LOCALE_STORAGE_KEY, 'en-US');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should render hero, mockups, how it works, benefits, and Forizi footer when logged out', () => {
    renderLanding(null);

    expect(
      screen.getByRole('heading', { name: 'Know your exact finish time every workday.' }),
    ).toBeInTheDocument();

    expect(screen.getByText('09:00')).toBeInTheDocument();
    expect(screen.getByText('13:00')).toBeInTheDocument();
    expect(screen.getByText('14:00')).toBeInTheDocument();
    expect(screen.getByText('--:--')).toBeInTheDocument();
    expect(screen.getByText('18:15')).toBeInTheDocument();
    expect(screen.getByText('07h 00m')).toBeInTheDocument();
    expect(screen.getByText('04h 15m')).toBeInTheDocument();
    expect(screen.getByText('08h 00m')).toBeInTheDocument();
    expect(screen.getByText('+01h 24m')).toBeInTheDocument();
    expect(screen.getByText('15m · within limit')).toBeInTheDocument();
    expect(screen.getByText('15m · 2 periods')).toBeInTheDocument();
    expect(screen.getAllByText('0m')).toHaveLength(2);
    expect(screen.getByText('1 entry · 15m')).toBeInTheDocument();
    expect(screen.getByText('Quick errand')).toBeInTheDocument();
    expect(screen.getByText('8h (480m)')).toBeInTheDocument();
    expect(screen.getByText('1h (60m)')).toBeInTheDocument();
    expect(screen.getByText('±12m')).toBeInTheDocument();
    expect(screen.getByText('Sun')).toBeInTheDocument();
    expect(screen.getByText('Sat')).toBeInTheDocument();

    expect(
      screen.getByText('Arrived 15 minutes late or went 3 minutes over your snack break?'),
    ).toBeInTheDocument();

    const companyLinks = screen.getAllByRole('link', { name: 'Forizi' });
    expect(companyLinks).toHaveLength(2);
    for (const companyLink of companyLinks) {
      expect(companyLink).toHaveAttribute('href', 'https://forizi.com.br');
      expect(companyLink).toHaveAttribute('target', '_blank');
      expect(companyLink).toHaveAttribute('rel', 'noopener noreferrer');
    }

    const contactLink = screen.getByRole('link', { name: 'contato@forizi.com.br' });
    expect(contactLink).toHaveAttribute('href', 'mailto:contato@forizi.com.br');

    for (const privacyLink of screen.getAllByRole('link', { name: 'Privacy Policy' }))
      expect(privacyLink).toHaveAttribute('href', '/privacy');

    for (const termsLink of screen.getAllByRole('link', { name: 'Terms of Use' }))
      expect(termsLink).toHaveAttribute('href', '/terms');

    expect(screen.getByText(`v${APP_VERSION}`)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Get started free' })).toHaveAttribute(
      'href',
      '/register',
    );
  });

  it('should toggle mockup timeline preview between 24h and 12h', async () => {
    const user = userEvent.setup();
    renderLanding(null);

    expect(screen.getByText('18:15')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Switch to 12h format' }));

    expect(screen.getByText('06:15 PM')).toBeInTheDocument();
    expect(screen.getByText('09:00 AM')).toBeInTheDocument();
  });

  it('should translate landing copy when toggling language to PT-BR', async () => {
    const user = userEvent.setup();
    renderLanding(null);

    const toggleButtons = screen.getAllByRole('button', {
      name: 'Switch language to Portuguese (Brazil)',
    });

    await user.click(toggleButtons[0]);

    expect(
      screen.getByRole('heading', {
        name: 'Saiba exatamente a que horas você termina o expediente.',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('Dom')).toBeInTheDocument();
    expect(screen.getByText('Sáb')).toBeInTheDocument();
    for (const privacyLink of screen.getAllByRole('link', { name: 'Política de Privacidade' }))
      expect(privacyLink).toHaveAttribute('href', '/privacy');
  });

  it('should show Open Time Tracking CTAs when user is authenticated', () => {
    renderLanding(SAMPLE_USER);

    expect(screen.getByRole('link', { name: 'Go to Time Tracking' })).toHaveAttribute(
      'href',
      '/tracking',
    );
    expect(screen.getAllByRole('link', { name: 'Open Time Tracking' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: 'Get started free' })).not.toBeInTheDocument();
  });
});
