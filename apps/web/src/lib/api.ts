const ACCESS_TOKEN_KEY = 'jci_cast_access_token';
const REFRESH_TOKEN_KEY = 'jci_cast_refresh_token';

export function getAccessToken(): string | null {
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function saveTokens(accessToken: string, refreshToken: string): void {
  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
}

export function clearTokens(): void {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
}

export class ApiRequestError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let refreshInFlight: Promise<boolean> | null = null;

async function attemptTokenRefresh(): Promise<boolean> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return false;

  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const res = await fetch('/api/v1/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) {
          clearTokens();
          return false;
        }
        const data = await res.json();
        saveTokens(data.accessToken, data.refreshToken);
        return true;
      } catch {
        clearTokens();
        return false;
      } finally {
        refreshInFlight = null;
      }
    })();
  }

  return refreshInFlight;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { skipAuth?: boolean } = {}
): Promise<T> {
  const { skipAuth = false, headers, ...rest } = options;

  const makeRequest = async () => {
    const reqHeaders = new Headers(headers);
    if (!reqHeaders.has('Content-Type') && rest.body && !(rest.body instanceof FormData)) {
      reqHeaders.set('Content-Type', 'application/json');
    }
    if (!skipAuth) {
      const token = getAccessToken();
      if (token) {
        reqHeaders.set('Authorization', `Bearer ${token}`);
      }
    }
    return fetch(path, { ...rest, headers: reqHeaders });
  };

  let res = await makeRequest();

  if (res.status === 401 && !skipAuth && getRefreshToken()) {
    const refreshed = await attemptTokenRefresh();
    if (refreshed) {
      res = await makeRequest();
    }
  }

  const text = await res.text();
  const data = text ? JSON.parse(text) : {};

  if (!res.ok) {
    throw new ApiRequestError(
      res.status,
      data.error ?? 'REQUEST_FAILED',
      data.message ?? `Request failed with status ${res.status}`
    );
  }

  return data as T;
}
