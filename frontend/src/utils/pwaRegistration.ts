export interface PwaRegistrationHandle {
  update: () => Promise<unknown>;
}

export interface RegisterSwOptions {
  immediate?: boolean;
  onRegisteredSW?: (swUrl: string, registration: PwaRegistrationHandle | undefined) => void;
}

export type RegisterSwFn = (options?: RegisterSwOptions) => unknown;

const UPDATE_CHECK_INTERVAL_MS = 5 * 60_000;
const FOCUS_THROTTLE_MS = 30_000;

export function setupPwaAutoUpdate(
  registerSw: RegisterSwFn,
  onReload: () => void = () => window.location.reload(),
): () => void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator))
    return () => {};

  const serviceWorker = navigator.serviceWorker;
  const hadController = Boolean(serviceWorker.controller);
  let activeRegistration: PwaRegistrationHandle | undefined;
  let lastUpdateCheckAt = 0;
  let reloading = false;
  let intervalId: number | undefined;

  const checkForUpdate = (): void => {
    if (!activeRegistration) return;

    const now = Date.now();

    if (now - lastUpdateCheckAt < FOCUS_THROTTLE_MS) return;

    lastUpdateCheckAt = now;
    void activeRegistration.update();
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

  registerSw({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      activeRegistration = registration;

      if (!registration) return;

      lastUpdateCheckAt = Date.now();
      intervalId = window.setInterval(() => {
        lastUpdateCheckAt = Date.now();
        void registration.update();
      }, UPDATE_CHECK_INTERVAL_MS);
    },
  });

  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('focus', handleFocus);
  serviceWorker.addEventListener('controllerchange', handleControllerChange);

  return () => {
    if (intervalId !== undefined) window.clearInterval(intervalId);

    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('focus', handleFocus);
    serviceWorker.removeEventListener('controllerchange', handleControllerChange);
  };
}
