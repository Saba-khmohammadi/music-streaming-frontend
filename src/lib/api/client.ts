import { ApiError } from './types';

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000/api/v1').replace(/\/$/, '');
let csrfReady = false;
let refreshPromise: Promise<boolean> | null = null;

function getCookie(name: string): string {
  if (typeof document === 'undefined') return '';
  const item = document.cookie.split('; ').find((part) => part.startsWith(`${name}=`));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : '';
}

async function ensureCsrf(): Promise<void> {
  if (csrfReady || typeof window === 'undefined') return;
  await fetch(`${API_BASE_URL}/auth/csrf/`, { credentials: 'include' });
  csrfReady = true;
}

async function refreshSession(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      await ensureCsrf();
      const response = await fetch(`${API_BASE_URL}/auth/refresh/`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-CSRFToken': getCookie('csrftoken') },
      });
      return response.ok;
    })().finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
}

function extractMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const error = (payload as { error?: { details?: unknown } }).error;
  const details = error?.details;
  if (typeof details === 'string') return details;
  if (details && typeof details === 'object') {
    const first = Object.values(details as Record<string, unknown>)[0];
    if (typeof first === 'string') return first;
    if (Array.isArray(first) && typeof first[0] === 'string') return first[0];
  }
  return fallback;
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  // API payload interfaces do not need an index signature. Any object payload
  // is serialized as JSON; native BodyInit values (for example FormData) pass through.
  body?: BodyInit | object | null;
  retryAuth?: boolean;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) await ensureCsrf();

  const headers = new Headers(options.headers);
  let body = options.body as BodyInit | null | undefined;
  if (body && !(body instanceof FormData) && typeof body === 'object') {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(body);
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) headers.set('X-CSRFToken', getCookie('csrftoken'));

  const response = await fetch(`${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`, {
    ...options,
    method,
    body,
    headers,
    credentials: 'include',
  });

  if (response.status === 401 && options.retryAuth !== false && !path.startsWith('/auth/')) {
    const refreshed = await refreshSession();
    if (refreshed) return apiRequest<T>(path, { ...options, retryAuth: false });
  }

  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new ApiError(extractMessage(payload, response.statusText || 'Request failed.'), response.status, payload);
  }
  if (response.status === 204) return undefined as T;
  const contentType = response.headers.get('content-type') || '';
  return contentType.includes('application/json') ? response.json() : (response as unknown as T);
}

export function apiUrl(path: string): string {
  return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}
