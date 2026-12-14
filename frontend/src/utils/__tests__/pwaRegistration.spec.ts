import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setupPwaAutoUpdate, type PwaRegistrationHandle } from '../pwaRegistration';

describe('setupPwaAutoUpdate', () => {
  const originalServiceWorker = navigator.serviceWorker;

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: originalServiceWorker,
    });
  });

  it('should check for service worker updates on interval and tab focus, and reload once on controllerchange', async () => {
    const listeners = new Map<string, EventListener>();
    const updateMock = vi.fn().mockResolvedValue(undefined);
    const reloadMock = vi.fn();

    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        controller: {},
        addEventListener: (event: string, listener: EventListener) => {
          listeners.set(event, listener);
        },
        removeEventListener: (event: string) => {
          listeners.delete(event);
        },
      },
    });

    const registration: PwaRegistrationHandle = { update: updateMock };
    const cleanup = setupPwaAutoUpdate(async () => registration, reloadMock);

    await Promise.resolve();

    vi.advanceTimersByTime(5 * 60_000);
    expect(updateMock).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(35_000);
    window.dispatchEvent(new Event('focus'));
    expect(updateMock).toHaveBeenCalledTimes(2);

    const onControllerChange = listeners.get('controllerchange');
    expect(onControllerChange).toBeDefined();

    onControllerChange?.(new Event('controllerchange'));
    onControllerChange?.(new Event('controllerchange'));
    expect(reloadMock).toHaveBeenCalledTimes(1);

    cleanup();
  });

  it('should not reload on initial service worker installation when no controller existed', async () => {
    const listeners = new Map<string, EventListener>();
    const reloadMock = vi.fn();

    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        controller: null,
        addEventListener: (event: string, listener: EventListener) => {
          listeners.set(event, listener);
        },
        removeEventListener: vi.fn(),
      },
    });

    const cleanup = setupPwaAutoUpdate(async () => undefined, reloadMock);
    await Promise.resolve();

    listeners.get('controllerchange')?.(new Event('controllerchange'));

    expect(reloadMock).not.toHaveBeenCalled();
    cleanup();
  });

  it('should swallow offline or transient rejection errors from registration and update()', async () => {
    const updateMock = vi.fn().mockRejectedValue(new Error('Network offline'));

    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        controller: {},
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
    });

    const cleanup = setupPwaAutoUpdate(async () => ({ update: updateMock }), vi.fn());
    await Promise.resolve();

    vi.advanceTimersByTime(5 * 60_000);
    await Promise.resolve();

    expect(updateMock).toHaveBeenCalledTimes(1);
    cleanup();

    const failedCleanup = setupPwaAutoUpdate(async () => {
      throw new Error('Registration unavailable');
    }, vi.fn());
    await Promise.resolve();
    failedCleanup();
  });
});
