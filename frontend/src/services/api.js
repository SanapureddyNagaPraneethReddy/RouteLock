import axios from 'axios';
import { normalizeAxiosError } from '../utils/errors';

export const TOKEN_STORAGE_KEY = 'routelock_access_token';
export const USER_STORAGE_KEY = 'routelock_user';

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config) => {
    try {
      const token = window.localStorage.getItem(TOKEN_STORAGE_KEY);
      if (token) {
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch {
      // Ignore storage access failures in restricted environments.
    }
    return config;
  },
  (error) => Promise.reject(normalizeAxiosError(error)),
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const normalized = normalizeAxiosError(error);
    const requestUrl = error?.config?.url || '';
    const isAuthAttempt =
      requestUrl.includes('/auth/login') || requestUrl.includes('/auth/register');

    if (normalized.status === 401 && !isAuthAttempt && typeof unauthorizedHandler === 'function') {
      unauthorizedHandler(normalized.message);
    }

    return Promise.reject(normalized);
  },
);

export async function checkHealth() {
  const { data } = await api.get('/health');
  return data;
}
