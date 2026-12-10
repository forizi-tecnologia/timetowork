import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider, LOCALE_STORAGE_KEY } from '@/contexts/I18nContext';
import { PreferencesProvider } from '@/contexts/PreferencesContext';
import { PrivacyPolicyPage } from '@/pages/legal/PrivacyPolicyPage';
import { TermsOfUsePage } from '@/pages/legal/TermsOfUsePage';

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

describe('Legal pages', () => {
  beforeEach(() => {
    const storage = installMemoryStorage();
    storage.setItem(LOCALE_STORAGE_KEY, 'en-US');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should render PrivacyPolicyPage with Forizi details, LGPD section, and PT-BR toggle', async () => {
    const user = userEvent.setup();

    render(
      <I18nProvider>
        <PreferencesProvider>
          <MemoryRouter initialEntries={['/privacy']}>
            <PrivacyPolicyPage />
          </MemoryRouter>
        </PreferencesProvider>
      </I18nProvider>,
    );

    expect(screen.getByRole('heading', { name: 'Privacy Policy' })).toBeInTheDocument();
    expect(screen.getByText('Our commitment')).toBeInTheDocument();
    expect(screen.getByText('7. Your rights (LGPD)')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'contato@forizi.com.br' }).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Terms of Use' })).toHaveAttribute('href', '/terms');

    await user.click(
      screen.getByRole('button', { name: 'Switch language to Portuguese (Brazil)' }),
    );

    expect(screen.getByRole('heading', { name: 'Política de Privacidade' })).toBeInTheDocument();
  });

  it('should render TermsOfUsePage with Forizi contact links and privacy link', () => {
    render(
      <I18nProvider>
        <PreferencesProvider>
          <MemoryRouter initialEntries={['/terms']}>
            <TermsOfUsePage />
          </MemoryRouter>
        </PreferencesProvider>
      </I18nProvider>,
    );

    expect(screen.getByRole('heading', { name: 'Terms of Use' })).toBeInTheDocument();
    expect(screen.getByText('9. Governing Law')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'contato@forizi.com.br' }).length).toBe(2);
    expect(screen.getAllByRole('link', { name: 'Privacy Policy' })[0]).toHaveAttribute(
      'href',
      '/privacy',
    );
  });
});
