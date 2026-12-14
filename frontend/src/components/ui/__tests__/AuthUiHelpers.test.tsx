import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageToggle, PasswordInput } from '@/components/ui';
import { I18nProvider, LOCALE_STORAGE_KEY } from '@/contexts/I18nContext';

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

describe('Auth UI helper components', () => {
  let storage: Storage;

  beforeEach(() => {
    storage = createMemoryStorage();
    vi.stubGlobal('localStorage', storage);
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: storage,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('LanguageToggle', () => {
    it('should display active locale and toggle between EN-US and PT-BR', async () => {
      const user = userEvent.setup();
      storage.setItem(LOCALE_STORAGE_KEY, 'en-US');

      render(
        <I18nProvider>
          <LanguageToggle />
        </I18nProvider>,
      );

      const button = screen.getByRole('button', {
        name: 'Switch language to Portuguese (Brazil)',
      });
      expect(button).toHaveTextContent('EN-US');

      await user.click(button);

      expect(
        screen.getByRole('button', { name: 'Mudar idioma para Inglês (EUA)' }),
      ).toHaveTextContent('PT-BR');
    });

    it('should open circular flag menu downward and switch locale when selecting an option', async () => {
      const user = userEvent.setup();
      storage.setItem(LOCALE_STORAGE_KEY, 'en-US');

      render(
        <I18nProvider>
          <LanguageToggle variant="flag-menu" />
        </I18nProvider>,
      );

      await user.click(screen.getByRole('button', { name: 'Language' }));

      const ptOption = screen.getByRole('menuitemradio', { name: 'Português (BR)' });
      const enOption = screen.getByRole('menuitemradio', { name: 'English (US)' });
      expect(enOption).toHaveAttribute('aria-checked', 'true');
      expect(ptOption).toHaveAttribute('aria-checked', 'false');

      await user.click(ptOption);

      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Idioma' })).toBeInTheDocument();
    });
  });

  describe('PasswordInput', () => {
    it('should toggle password visibility and preserve accessibility attributes', async () => {
      const user = userEvent.setup();

      render(
        <I18nProvider>
          <PasswordInput
            label="Password"
            required
            autoComplete="current-password"
            error="Password is required."
          />
        </I18nProvider>,
      );

      const input = screen.getByLabelText(/Password/, { selector: 'input' });
      expect(input).toHaveAttribute('type', 'password');
      expect(input).toHaveAttribute('aria-required', 'true');
      expect(input).toHaveAttribute('aria-invalid', 'true');
      expect(input).toHaveAttribute('autocomplete', 'current-password');
      expect(screen.getByRole('alert')).toHaveTextContent('Password is required.');

      const toggleButton = screen.getByRole('button', { name: 'Show password' });
      await user.click(toggleButton);

      expect(input).toHaveAttribute('type', 'text');
      expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });
  });
});
