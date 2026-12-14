export interface PwaRegistrationHandle {
  update: () => Promise<unknown>;
}

export type RegisterSwFn = () => Promise<PwaRegistrationHandle | undefined>;

const UPDATE_CHECK_INTERVAL_MS = 5 * 60_000;
const FOCUS_THROTTLE_MS = 30_000;
const SW_URL = '/sw.js';

async function runUpdateCheck(registration: PwaRegistrationHandle): Promise<void> {
  try {
    await registration.update();
  } catch {
    // Ignore transient network or offline errors during background SW update checks
  }
}

export function setupPwaAutoUpdate(
  registerSw: RegisterSwFn = () => navigator.serviceWorker.register(SW_URL, { scope: '/' }),
  onReload: () => void = () => window.location.reload(),
): () => void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator))
    return () => {};

  const serviceWorker = navigator.serviceWorker;
  const hadController = Boolean(serviceWorker.controller);
  let activeRegistration: PwaRegistrationHandle | undefined;
  let lastUpdateCheckAt = 0;
  let reloading = false;
  let disposed = false;
  let intervalId: number | undefined;

  const checkForUpdate = (): void => {
    if (!activeRegistration) return;

    const now = Date.now();

    if (now - lastUpdateCheckAt < FOCUS_THROTTLE_MS) return;

    lastUpdateCheckAt = now;
    void runUpdateCheck(activeRegistration);
  };

  const handleVisibilityChange = (): void => {
    if (document.visibilityState === 'visible') checkForUpdate();
  };

  const handleFocus = (): void => {
    checkForUpdate();
  };

  const handleControllerChange = (): void => {
    if (!hadController || reloading) return;

    reloading = true;
    onReload();
  };

  async function initRegistration(): Promise<void> {
    try {
      const registration = await registerSw();

      if (disposed || !registration) return;

      activeRegistration = registration;
      lastUpdateCheckAt = Date.now();
      intervalId = window.setInterval(() => {
        lastUpdateCheckAt = Date.now();
        void runUpdateCheck(registration);
      }, UPDATE_CHECK_INTERVAL_MS);
    } catch {
      // Ignore registration failures in unsupported or offline environments
    }
  }

  void initRegistration();

  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('focus', handleFocus);
  serviceWorker.addEventListener('controllerchange', handleControllerChange);

  return () => {
    disposed = true;

    if (intervalId !== undefined) window.clearInterval(intervalId);

    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('focus', handleFocus);
    serviceWorker.removeEventListener('controllerchange', handleControllerChange);
  };
}
