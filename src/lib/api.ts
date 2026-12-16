const LEGACY_TOKEN_STORAGE_KEY = 'haulledger_jwt_token';
const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

let memoryAuthToken: string | null = null;
let unauthorizedListener: (() => void) | null = null;

// Remove any previously persisted browser tokens so every fresh visit requires sign-in
try {
  window.localStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
  window.sessionStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
} catch {
  // Ignore storage access errors
}

export function setUnauthorizedListener(listener: (() => void) | null): void {
  unauthorizedListener = listener;
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

export function setAuthToken(token: string): void {
  memoryAuthToken = token || null;
}

export function clearAuthToken(): void {
  memoryAuthToken = null;
  try {
    window.localStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
    window.sessionStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function resolveApiUrl(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${API_BASE}${path}`;
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const DEFAULT_FETCH_TIMEOUT_MS = 18000;
const DOWNLOAD_TIMEOUT_MS = 30000;

function isTransientNetworkError(err: unknown): boolean {
  if (err instanceof ApiError) {
    return err.status === 0 || err.status === 408 || err.status === 502 || err.status === 503 || err.status === 504;
  }
  return err instanceof TypeError || (err instanceof DOMException && err.name === 'AbortError');
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = options.signal;
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut) {
      throw new ApiError('Connection timed out. Please check your internet connection.', 408, 'REQUEST_TIMEOUT');
    }
    throw new ApiError(
      err instanceof Error ? err.message : 'Network connection failed.',
      0,
      'NETWORK_ERROR'
    );
  } finally {
    window.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const canRetry = method === 'GET' || method === 'HEAD';
  const maxAttempts = canRetry ? 2 : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const headers = new Headers(options.headers);
    if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const token = getAuthToken();
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    try {
      const response = await fetchWithTimeout(
        resolveApiUrl(url),
        {
          ...options,
          headers,
          credentials: 'include',
        },
        DEFAULT_FETCH_TIMEOUT_MS
      );

      const isJson = response.headers.get('content-type')?.includes('application/json');
      const payload = isJson ? await response.json() : null;

      if (!response.ok) {
        const code = typeof payload?.code === 'string' ? payload.code : undefined;
        if (
          response.status === 401 &&
          code !== 'INVALID_CREDENTIALS' &&
          !url.includes('/api/auth/login') &&
          !url.includes('/api/auth/change-password')
        ) {
          clearAuthToken();
          unauthorizedListener?.();
        }

        const message =
          (payload && typeof payload.error === 'string' && payload.error) ||
          `Request failed (${response.status})`;
        const apiErr = new ApiError(message, response.status, code);
        if (attempt < maxAttempts && isTransientNetworkError(apiErr)) {
          await new Promise((r) => window.setTimeout(r, 700));
          continue;
        }
        throw apiErr;
      }

      return payload as T;
    } catch (err) {
      if (attempt < maxAttempts && isTransientNetworkError(err)) {
        await new Promise((r) => window.setTimeout(r, 700));
        continue;
      }
      throw err;
    }
  }

  throw new ApiError('Request failed after retry.', 0, 'NETWORK_ERROR');
}

export async function apiDownload(
  url: string,
  fallbackFileName: string,
  options: { method?: 'GET' | 'POST' } = {}
): Promise<{ fileName: string; totalRecords: number | null; checksum: string | null }> {
  const headers = new Headers();
  const token = getAuthToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetchWithTimeout(
    resolveApiUrl(url),
    {
      method: options.method ?? 'GET',
      headers,
      credentials: 'include',
    },
    DOWNLOAD_TIMEOUT_MS
  );

  if (!response.ok) {
    const isJson = response.headers.get('content-type')?.includes('application/json');
    const payload = isJson ? await response.json() : null;
    if (response.status === 401) {
      clearAuthToken();
      unauthorizedListener?.();
    }
    throw new ApiError(payload?.error || `Download failed (${response.status})`, response.status);
  }

  const disposition = response.headers.get('content-disposition') || '';
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  const fileName = match?.[1] || fallbackFileName;

  const totalHeader = response.headers.get('x-backup-total-records');
  const totalRecords = totalHeader !== null && /^\d+$/.test(totalHeader) ? Number(totalHeader) : null;
  const checksum = response.headers.get('x-backup-checksum');

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);

  return { fileName, totalRecords, checksum };
}

export function createRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function formatUSD(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function getTodayDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMonthStartDate(): string {
  return `${getTodayDate().slice(0, 7)}-01`;
}

export function checkPasswordRules(password: string) {
  return {
    minLength: password.length >= 8,
    hasLettersOrNumbers: /^[A-Za-z0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~\s]+$/.test(password),
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
  };
}
