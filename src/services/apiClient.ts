import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { storage } from './storage';

export const DEFAULT_SERVER_URL = 'https://sinorus-tradelite-web-849136206213.europe-west1.run.app';

let currentServerUrl = DEFAULT_SERVER_URL;
let accessToken: string | null = null;
let refreshToken: string | null = null;
let onSessionExpiredHandler: (() => void) | null = null;

export function setOnSessionExpired(handler: (() => void) | null) {
  onSessionExpiredHandler = handler;
}

export function setServerBaseUrl(url: string) {
  let clean = url.trim().replace(/\/+$/, '');
  if (clean && !/^https?:\/\//i.test(clean)) {
    clean = `https://${clean}`;
  }
  clean = clean.replace(/\/api\/v1$/i, '');
  currentServerUrl = clean || DEFAULT_SERVER_URL;
  apiClient.defaults.baseURL = `${currentServerUrl}/api/v1`;
}

export function getServerBaseUrl(): string {
  return currentServerUrl;
}

export function setAuthTokens(access: string | null, refresh?: string | null) {
  accessToken = access;
  if (refresh !== undefined) {
    refreshToken = refresh;
  }
}

export function getAccessToken(): string | null {
  return accessToken;
}

export const apiClient = axios.create({
  baseURL: `${DEFAULT_SERVER_URL}/api/v1`,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

// Request interceptor: attach JWT Bearer token
apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  config.baseURL = `${currentServerUrl}/api/v1`;
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

// Response interceptor: auto-refresh JWT on 401
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    if (error.response?.status === 401 && refreshToken && original && !original._retry) {
      original._retry = true;
      try {
        const res = await axios.post(`${currentServerUrl}/api/v1/token/refresh/`, {
          refresh: refreshToken,
        });
        const newAccess = res.data?.access;
        if (newAccess) {
          const newRefresh = res.data?.refresh || refreshToken;
          accessToken = newAccess;
          refreshToken = newRefresh;
          await storage.saveTokens(newAccess, newRefresh);
          original.headers.Authorization = `Bearer ${newAccess}`;
          return apiClient(original);
        }
      } catch {
        accessToken = null;
        refreshToken = null;
        await storage.clearTokens();
        onSessionExpiredHandler?.();
      }
    }
    return Promise.reject(error);
  }
);
