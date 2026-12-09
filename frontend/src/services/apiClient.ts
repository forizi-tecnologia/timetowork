import axios from 'axios';

const DEFAULT_API_BASE_URL = '/api';
const REQUEST_TIMEOUT_MS = 15000;

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL,
  withCredentials: true,
  timeout: REQUEST_TIMEOUT_MS,
  headers: {
    'Content-Type': 'application/json',
  },
});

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
