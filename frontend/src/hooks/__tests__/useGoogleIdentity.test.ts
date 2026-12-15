import { act, renderHook, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider, LOCALE_STORAGE_KEY } from '@/contexts/I18nContext';
import { useGoogleIdentity } from '@/hooks/useGoogleIdentity';
import { useI18n } from '@/hooks/useI18n';
import { authService } from '@/services/authService';
import type { GoogleCredentialResponse, GoogleIdConfiguration } from '@/types/google';

vi.mock('@/services/authService', () => ({
  authService: {
    getGoogleConfig: vi.fn(),
    getGoogleNonce: vi.fn(),
  },
}));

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

describe('useGoogleIdentity', () => {
  let capturedCallback: ((response: GoogleCredentialResponse) => void) | null = null;
  let initializeMock: ReturnType<typeof vi.fn>;
  let renderButtonMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    capturedCallback = null;
    const storage = installMemoryStorage();
    storage.setItem(LOCALE_STORAGE_KEY, 'en-US');

    initializeMock = vi.fn((config: GoogleIdConfiguration) => {
      capturedCallback = config.callback;
    });
    renderButtonMock = vi.fn((parent: HTMLElement) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Continue with Google';
      parent.appendChild(btn);
    });

    window.google = {
      accounts: {
        id: {
          initialize: initializeMock,
          renderButton: renderButtonMock,
        },
      },
    };
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete window.google;
    document.head.querySelectorAll('script[src*="accounts.google.com/gsi/client"]').forEach(el => {
      el.remove();
    });
  });

  it('should stay disabled and unavailable=false when backend google config is disabled', async () => {
    vi.mocked(authService.getGoogleConfig).mockResolvedValue({ enabled: false, clientId: null });
    const containerRef = createRef<HTMLDivElement>();
    const container = document.createElement('div');
    Object.defineProperty(containerRef, 'current', { value: container, writable: true });

    const { result } = renderHook(
      () =>
        useGoogleIdentity({
          containerRef,
          onCredential: vi.fn(),
          onError: vi.fn(),
        }),
      { wrapper: I18nProvider },
    );

    await waitFor(() => {
      expect(authService.getGoogleConfig).toHaveBeenCalledTimes(1);
    });

    expect(result.current.available).toBe(false);
    expect(result.current.ready).toBe(false);
    expect(result.current.unavailable).toBe(false);
    expect(authService.getGoogleNonce).not.toHaveBeenCalled();
  });

  it('should initialize GIS and render button with clamped width and locale', async () => {
    vi.mocked(authService.getGoogleConfig).mockResolvedValue({
      enabled: true,
      clientId: 'client-123',
    });
    vi.mocked(authService.getGoogleNonce).mockResolvedValue({
      nonce: 'nonce-1',
      clientId: 'client-123',
    });

    const container = document.createElement('div');
    Object.defineProperty(container, 'clientWidth', { configurable: true, value: 520 });
    const containerRef = createRef<HTMLDivElement>();
    Object.defineProperty(containerRef, 'current', { value: container, writable: true });

    const { result } = renderHook(
      () => {
        const i18n = useI18n();
        const google = useGoogleIdentity({
          containerRef,
          onCredential: vi.fn(),
          onError: vi.fn(),
        });
        return { i18n, google };
      },
      { wrapper: I18nProvider },
    );

    await waitFor(() => {
      expect(result.current.google.ready).toBe(true);
    });

    expect(result.current.google.available).toBe(true);
    expect(result.current.google.unavailable).toBe(false);
    expect(initializeMock).toHaveBeenCalledWith(
      expect.objectContaining({
        client_id: 'client-123',
        nonce: 'nonce-1',
        auto_select: false,
        cancel_on_tap_outside: true,
        use_fedcm_for_prompt: true,
      }),
    );
    expect(renderButtonMock).toHaveBeenCalledWith(container, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      shape: 'pill',
      text: 'continue_with',
      locale: 'en-US',
      width: 400,
    });

    act(() => {
      result.current.i18n.setLocale('pt-BR');
    });

    await waitFor(() => {
      expect(renderButtonMock).toHaveBeenLastCalledWith(
        container,
        expect.objectContaining({ locale: 'pt-BR' }),
      );
    });
  });

  it('should refresh nonce silently on first credential failure and report error on second consecutive failure', async () => {
    vi.mocked(authService.getGoogleConfig).mockResolvedValue({
      enabled: true,
      clientId: 'client-123',
    });
    vi.mocked(authService.getGoogleNonce)
      .mockResolvedValueOnce({ nonce: 'nonce-1', clientId: 'client-123' })
      .mockResolvedValueOnce({ nonce: 'nonce-2', clientId: 'client-123' })
      .mockResolvedValueOnce({ nonce: 'nonce-3', clientId: 'client-123' });

    const container = document.createElement('div');
    const containerRef = createRef<HTMLDivElement>();
    Object.defineProperty(containerRef, 'current', { value: container, writable: true });

    const authError = new Error('Token expired');
    const onCredential = vi.fn().mockRejectedValue(authError);
    const onError = vi.fn();

    const { result } = renderHook(
      () =>
        useGoogleIdentity({
          containerRef,
          onCredential,
          onError,
          reportErrorImmediately: false,
        }),
      { wrapper: I18nProvider },
    );

    await waitFor(() => {
      expect(result.current.ready).toBe(true);
    });

    await act(async () => {
      capturedCallback?.({ credential: 'jwt-1' });
    });

    await waitFor(() => {
      expect(initializeMock).toHaveBeenCalledWith(expect.objectContaining({ nonce: 'nonce-2' }));
    });
    expect(onError).not.toHaveBeenCalled();

    await act(async () => {
      capturedCallback?.({ credential: 'jwt-2' });
    });

    await waitFor(() => {
      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith(authError);
    });
  });

  it('should report error immediately when reportErrorImmediately is true', async () => {
    vi.mocked(authService.getGoogleConfig).mockResolvedValue({
      enabled: true,
      clientId: 'client-123',
    });
    vi.mocked(authService.getGoogleNonce)
      .mockResolvedValueOnce({ nonce: 'nonce-1', clientId: 'client-123' })
      .mockResolvedValueOnce({ nonce: 'nonce-2', clientId: 'client-123' });

    const container = document.createElement('div');
    const containerRef = createRef<HTMLDivElement>();
    Object.defineProperty(containerRef, 'current', { value: container, writable: true });

    const linkError = new Error('Already linked');
    const onCredential = vi.fn().mockRejectedValue(linkError);
    const onError = vi.fn();

    const { result } = renderHook(
      () =>
        useGoogleIdentity({
          containerRef,
          onCredential,
          onError,
          reportErrorImmediately: true,
        }),
      { wrapper: I18nProvider },
    );

    await waitFor(() => {
      expect(result.current.ready).toBe(true);
    });

    await act(async () => {
      capturedCallback?.({ credential: 'jwt-1' });
    });

    await waitFor(() => {
      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith(linkError);
    });
  });

  it('should mark unavailable after 5000ms if GIS button fails to render into container', async () => {
    vi.useFakeTimers();
    vi.mocked(authService.getGoogleConfig).mockResolvedValue({
      enabled: true,
      clientId: 'client-123',
    });
    vi.mocked(authService.getGoogleNonce).mockResolvedValue({
      nonce: 'nonce-1',
      clientId: 'client-123',
    });
    renderButtonMock.mockImplementation(() => undefined);

    const container = document.createElement('div');
    const containerRef = createRef<HTMLDivElement>();
    Object.defineProperty(containerRef, 'current', { value: container, writable: true });

    const { result } = renderHook(
      () =>
        useGoogleIdentity({
          containerRef,
          onCredential: vi.fn(),
          onError: vi.fn(),
        }),
      { wrapper: I18nProvider },
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(result.current.available).toBe(true);
    expect(renderButtonMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(5000);
    });

    expect(result.current.unavailable).toBe(true);
    expect(result.current.ready).toBe(false);
  });

  it('should clean up cached script promise on script load failure and recover on retry', async () => {
    delete window.google;

    vi.mocked(authService.getGoogleConfig).mockResolvedValue({
      enabled: true,
      clientId: 'client-123',
    });
    vi.mocked(authService.getGoogleNonce).mockResolvedValue({
      nonce: 'nonce-1',
      clientId: 'client-123',
    });

    const container = document.createElement('div');
    const containerRef = createRef<HTMLDivElement>();
    Object.defineProperty(containerRef, 'current', { value: container, writable: true });

    const { result, unmount } = renderHook(
      () =>
        useGoogleIdentity({
          containerRef,
          onCredential: vi.fn(),
          onError: vi.fn(),
        }),
      { wrapper: I18nProvider },
    );

    await waitFor(() => {
      expect(
        document.head.querySelector('script[src="https://accounts.google.com/gsi/client"]'),
      ).not.toBeNull();
    });

    const script = document.head.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    act(() => {
      script?.dispatchEvent(new Event('error'));
    });

    await waitFor(() => {
      expect(result.current.unavailable).toBe(true);
    });
    expect(
      document.head.querySelector('script[src="https://accounts.google.com/gsi/client"]'),
    ).toBeNull();
    unmount();

    // Retry mounting: script should be injected again cleanly
    const { result: retryResult } = renderHook(
      () =>
        useGoogleIdentity({
          containerRef,
          onCredential: vi.fn(),
          onError: vi.fn(),
        }),
      { wrapper: I18nProvider },
    );

    await waitFor(() => {
      expect(
        document.head.querySelector('script[src="https://accounts.google.com/gsi/client"]'),
      ).not.toBeNull();
    });

    const retryScript = document.head.querySelector(
      'script[src="https://accounts.google.com/gsi/client"]',
    );
    window.google = {
      accounts: {
        id: {
          initialize: initializeMock,
          renderButton: renderButtonMock,
        },
      },
    };
    act(() => {
      retryScript?.dispatchEvent(new Event('load'));
    });

    await waitFor(() => {
      expect(retryResult.current.ready).toBe(true);
    });
  });
});
