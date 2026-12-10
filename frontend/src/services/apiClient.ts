import axios from 'axios';

const DEFAULT_API_BASE_URL = '/api';
const REQUEST_TIMEOUT_MS = 15000;
const HTTP_UNAUTHORIZED = 401;
const AUTH_ENDPOINT_PREFIX = '/auth/';

export const AUTH_UNAUTHORIZED_EVENT = 'ttw:unauthorized';

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL,
  withCredentials: true,
  timeout: REQUEST_TIMEOUT_MS,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.response.use(
  response => response,
  error => {
    if (axios.isAxiosError(error) && error.response?.status === HTTP_UNAUTHORIZED) {
      const requestUrl = error.config?.url ?? '';
      const isAuthEndpoint = requestUrl.startsWith(AUTH_ENDPOINT_PREFIX);

      if (!isAuthEndpoint && typeof window !== 'undefined')
        window.dispatchEvent(new CustomEvent(AUTH_UNAUTHORIZED_EVENT));
    }

    return Promise.reject(error);
  },
);

export function extractApiErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const serverMessage = error.response?.data?.message;

    if (typeof serverMessage === 'string' && serverMessage.trim().length > 0)
      return serverMessage;
  }

  if (error instanceof Error && error.message.trim().length > 0)
    return error.message;

  return fallback;
}

export function extractApiErrorCode(error: unknown): string | null {
  if (!axios.isAxiosError(error)) return null;

  if (!error.response) return 'NETWORK_ERROR';

  const data = error.response.data as { code?: unknown } | undefined;

  if (typeof data?.code === 'string' && data.code.trim().length > 0)
    return data.code.trim();

  if (error.response.status === HTTP_UNAUTHORIZED) return 'UNAUTHORIZED';

  return null;
}

export function extractApiErrorParams(error: unknown): Record<string, string | number> {
  if (!axios.isAxiosError(error)) return {};

  const data = error.response?.data as { params?: unknown } | undefined;

  if (!data?.params || typeof data.params !== 'object' || Array.isArray(data.params))
    return {};

  const extracted: Record<string, string | number> = {};

  for (const [key, value] of Object.entries(data.params as Record<string, unknown>))
    if (typeof value === 'string' || typeof value === 'number')
      extracted[key] = value;

  return extracted;
}
