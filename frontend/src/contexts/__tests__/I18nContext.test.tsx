import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider, LOCALE_STORAGE_KEY } from '@/contexts/I18nContext';
import { useI18n } from '@/hooks/useI18n';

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

function makeAxiosError(status: number, data: Record<string, unknown>): AxiosError {
  const headers = new AxiosHeaders();
  return new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
    status,
    statusText: 'Error',
    headers,
    config: { headers },
    data,
  });
}

function I18nProbe({ sampleError }: { sampleError?: unknown }) {
  const { locale, toggleLocale, setLocale, t, translateApiError } = useI18n();

  return (
    <div>
      <span data-testid="locale">{locale}</span>
      <span data-testid="nav-label">{t.nav.timeTracking}</span>
      <span data-testid="error-label">
        {sampleError ? translateApiError(sampleError, 'Fallback error') : ''}
      </span>
      <button type="button" onClick={toggleLocale}>
        Toggle
      </button>
      <button type="button" onClick={() => setLocale('pt-BR')}>
        Set PT
      </button>
    </div>
  );
}

describe('I18nProvider', () => {
  const originalLanguagesDescriptor = Object.getOwnPropertyDescriptor(
    window.navigator,
    'languages',
  );
  const originalLanguageDescriptor = Object.getOwnPropertyDescriptor(
    window.navigator,
    'language',
  );
  let storage: Storage;

  beforeEach(() => {
    storage = createMemoryStorage();
    vi.stubGlobal('localStorage', storage);
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: storage,
    });
    document.documentElement.lang = '';
  });

  afterEach(() => {
    vi.unstubAllGlobals();

    if (originalLanguagesDescriptor)
      Object.defineProperty(window.navigator, 'languages', originalLanguagesDescriptor);

    if (originalLanguageDescriptor)
      Object.defineProperty(window.navigator, 'language', originalLanguageDescriptor);

    vi.restoreAllMocks();
  });

  it('should detect pt-BR from browser languages when no stored preference exists', () => {
    Object.defineProperty(window.navigator, 'languages', {
      configurable: true,
      value: ['pt-BR', 'en-US'],
    });

    render(
      <I18nProvider>
        <I18nProbe />
      </I18nProvider>,
    );

    expect(screen.getByTestId('locale')).toHaveTextContent('pt-BR');
    expect(screen.getByTestId('nav-label')).toHaveTextContent('Registro de Ponto');
    expect(document.documentElement.lang).toBe('pt-BR');
  });

  it('should default to en-US for non-Portuguese browser languages', () => {
    Object.defineProperty(window.navigator, 'languages', {
      configurable: true,
      value: ['es-ES', 'en-US'],
    });

    render(
      <I18nProvider>
        <I18nProbe />
      </I18nProvider>,
    );

    expect(screen.getByTestId('locale')).toHaveTextContent('en-US');
    expect(screen.getByTestId('nav-label')).toHaveTextContent('Time Tracking');
    expect(document.documentElement.lang).toBe('en-US');
  });

  it('should prefer persisted ttw_locale over browser languages and update on toggle', async () => {
    const user = userEvent.setup();
    storage.setItem(LOCALE_STORAGE_KEY, 'en-US');
    Object.defineProperty(window.navigator, 'languages', {
      configurable: true,
      value: ['pt-BR'],
    });

    render(
      <I18nProvider>
        <I18nProbe />
      </I18nProvider>,
    );

    expect(screen.getByTestId('locale')).toHaveTextContent('en-US');

    await user.click(screen.getByRole('button', { name: 'Toggle' }));

    expect(screen.getByTestId('locale')).toHaveTextContent('pt-BR');
    expect(storage.getItem(LOCALE_STORAGE_KEY)).toBe('pt-BR');
    expect(document.documentElement.lang).toBe('pt-BR');
  });

  it('should translate API error codes and interpolate parameters in the active locale', async () => {
    const user = userEvent.setup();
    storage.setItem(LOCALE_STORAGE_KEY, 'en-US');

    const error = makeAxiosError(400, {
      code: 'SESSION_LUNCH_MIN_DURATION',
      message: 'Lunch duration must be at least 45 minutes.',
      params: { minLunchMinutes: 45 },
    });

    render(
      <I18nProvider>
        <I18nProbe sampleError={error} />
      </I18nProvider>,
    );

    expect(screen.getByTestId('error-label')).toHaveTextContent(
      'Lunch duration must be at least 45 minutes.',
    );

    await user.click(screen.getByRole('button', { name: 'Set PT' }));

    expect(screen.getByTestId('error-label')).toHaveTextContent(
      'A duração do almoço deve ser de pelo menos 45 minutos.',
    );
  });
});
