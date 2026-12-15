import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useI18n } from '@/hooks/useI18n';
import { authService } from '@/services/authService';
import type { GoogleCredentialResponse } from '@/types/google';

const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
const RENDER_TIMEOUT_MS = 5000;
const BUTTON_WIDTH_MIN = 240;
const BUTTON_WIDTH_MAX = 400;
const BUTTON_WIDTH_FALLBACK = 320;

let gsiScriptPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined')
    return Promise.reject(new Error('Google Identity requires a browser environment.'));

  if (window.google?.accounts?.id) return Promise.resolve();

  if (gsiScriptPromise) return gsiScriptPromise;

  gsiScriptPromise = new Promise<void>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${GSI_SCRIPT_SRC}"]`,
    );
    const script = existingScript ?? document.createElement('script');

    function handleLoad() {
      if (window.google?.accounts?.id) {
        resolve();
        return;
      }

      gsiScriptPromise = null;
      reject(new Error('Google Identity script loaded without accounts.id.'));
    }

    function handleError() {
      gsiScriptPromise = null;
      script.remove();
      reject(new Error('Failed to load Google Identity script.'));
    }

    script.addEventListener('load', handleLoad, { once: true });
    script.addEventListener('error', handleError, { once: true });

    if (!existingScript) {
      script.src = GSI_SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  });

  return gsiScriptPromise;
}

export interface UseGoogleIdentityOptions {
  containerRef: RefObject<HTMLDivElement | null>;
  onCredential: (credential: string) => Promise<void> | void;
  onError: (error: unknown) => void;
  reportErrorImmediately?: boolean;
  enabled?: boolean;
}

export interface UseGoogleIdentityResult {
  available: boolean;
  ready: boolean;
  unavailable: boolean;
  refreshNonce: () => Promise<void>;
}

interface GoogleSessionState {
  clientId: string;
  nonce: string;
}

function getEnvClientId(): string | null {
  const raw = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  if (typeof raw !== 'string') return null;

  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function useGoogleIdentity({
  containerRef,
  onCredential,
  onError,
  reportErrorImmediately = false,
  enabled = true,
}: UseGoogleIdentityOptions): UseGoogleIdentityResult {
  const { locale } = useI18n();
  const [available, setAvailable] = useState(false);
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [session, setSession] = useState<GoogleSessionState | null>(null);

  const onCredentialRef = useRef(onCredential);
  const onErrorRef = useRef(onError);
  const reportErrorImmediatelyRef = useRef(reportErrorImmediately);
  const failureCountRef = useRef(0);
  const clientIdRef = useRef<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    onCredentialRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    reportErrorImmediatelyRef.current = reportErrorImmediately;
  }, [reportErrorImmediately]);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refreshNonce = useCallback(async () => {
    if (!enabled) return;

    const nonceData = await authService.getGoogleNonce();
    const resolvedClientId = getEnvClientId() ?? nonceData.clientId ?? clientIdRef.current;

    if (!resolvedClientId || !mountedRef.current) return;

    clientIdRef.current = resolvedClientId;
    setUnavailable(false);
    setSession({ clientId: resolvedClientId, nonce: nonceData.nonce });
  }, [enabled]);

  const handleCredentialResponse = useCallback(
    async (response: GoogleCredentialResponse) => {
      if (!response.credential) return;

      try {
        await onCredentialRef.current(response.credential);
        failureCountRef.current = 0;
      } catch (error) {
        failureCountRef.current += 1;
        const shouldReport = reportErrorImmediatelyRef.current || failureCountRef.current >= 2;

        if (shouldReport) onErrorRef.current(error);

        try {
          await refreshNonce();
        } catch {
          if (!shouldReport) onErrorRef.current(error);
        }
      }
    },
    [refreshNonce],
  );

  useEffect(() => {
    if (!enabled) {
      setAvailable(false);
      setReady(false);
      setUnavailable(false);
      setSession(null);
      return;
    }

    let active = true;

    async function setupGoogleIdentity() {
      let configClientId: string | null = null;
      let configEnabled = false;

      try {
        const config = await authService.getGoogleConfig();

        if (!active) return;

        configEnabled = config.enabled;
        configClientId = getEnvClientId() ?? config.clientId;
      } catch {
        if (!active) return;

        setAvailable(false);
        setReady(false);
        setUnavailable(false);
        setSession(null);
        return;
      }

      if (!configEnabled || !configClientId) {
        setAvailable(false);
        setReady(false);
        setUnavailable(false);
        setSession(null);
        return;
      }

      setAvailable(true);
      setUnavailable(false);

      try {
        const [, nonceData] = await Promise.all([
          loadGoogleIdentityScript(),
          authService.getGoogleNonce(),
        ]);

        if (!active) return;

        const resolvedClientId = getEnvClientId() ?? nonceData.clientId ?? configClientId;
        clientIdRef.current = resolvedClientId;
        setSession({ clientId: resolvedClientId, nonce: nonceData.nonce });
      } catch {
        if (!active) return;

        setUnavailable(true);
        setReady(false);
      }
    }

    void setupGoogleIdentity();

    return () => {
      active = false;
    };
  }, [enabled]);

  useEffect(() => {
    const element = containerRef.current;
    const googleId = window.google?.accounts?.id;

    if (!enabled || !available || !session || !element || !googleId) return;

    let settled = false;
    let observer: MutationObserver | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    function markRendered() {
      if (settled) return;

      settled = true;

      if (observer) {
        observer.disconnect();
        observer = null;
      }

      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }

      setReady(true);
      setUnavailable(false);
    }

    function markUnavailable() {
      if (settled) return;

      settled = true;

      if (observer) {
        observer.disconnect();
        observer = null;
      }

      setReady(false);
      setUnavailable(true);
    }

    element.innerHTML = '';

    if (typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(() => {
        if (element.childElementCount > 0) markRendered();
      });
      observer.observe(element, { childList: true, subtree: true });
    }

    timeoutId = setTimeout(() => {
      if (element.childElementCount > 0) {
        markRendered();
        return;
      }

      markUnavailable();
    }, RENDER_TIMEOUT_MS);

    try {
      googleId.initialize({
        client_id: session.clientId,
        nonce: session.nonce,
        callback: response => {
          void handleCredentialResponse(response);
        },
        auto_select: false,
        cancel_on_tap_outside: true,
        use_fedcm_for_prompt: true,
      });

      const baseWidth = element.clientWidth || BUTTON_WIDTH_FALLBACK;
      const width = Math.min(BUTTON_WIDTH_MAX, Math.max(BUTTON_WIDTH_MIN, baseWidth));

      googleId.renderButton(element, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        text: 'continue_with',
        locale,
        width,
      });

      if (element.childElementCount > 0) markRendered();
    } catch {
      markUnavailable();
    }

    return () => {
      settled = true;

      if (observer) {
        observer.disconnect();
        observer = null;
      }

      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
    };
  }, [enabled, available, session, locale, containerRef, handleCredentialResponse]);

  return {
    available,
    ready,
    unavailable,
    refreshNonce,
  };
}
