import axios, { AxiosError } from 'axios';
import { toast } from 'sonner';

const TOKEN_STORAGE_KEY = 'rag_chat_access_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '',
  timeout: 180000,
});

api.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ detail?: string }>) => {
    const status = error.response?.status;
    if (status === 401 && !error.config?.url?.includes('/api/auth/login')) {
      setStoredToken(null);
      window.dispatchEvent(new Event('rag:unauthorized'));
    } else if (status === 429) {
      const retryAfter = error.response?.headers?.['retry-after'];
      toast.error(
        retryAfter
          ? `Bạn gửi quá nhiều yêu cầu. Vui lòng thử lại sau ${retryAfter} giây.`
          : 'Quá nhiều yêu cầu, vui lòng thử lại sau.',
      );
    }
    return Promise.reject(error);
  },
);

export function getApiErrorMessage(err: unknown, fallback = 'Đã xảy ra lỗi, vui lòng thử lại'): string {
  if (axios.isAxiosError(err)) {
    const detail = (err.response?.data as { detail?: unknown } | undefined)?.detail;
    if (typeof detail === 'string' && detail.trim()) return detail;
    if (Array.isArray(detail) && detail.length > 0) {
      const first = detail[0] as { msg?: string };
      if (first?.msg) return first.msg;
    }
    if (err.message) return err.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
