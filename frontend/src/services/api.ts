export interface ApiValidationIssue {
  path: string;
  message: string;
}

export class ApiClientError extends Error {
  status: number;
  issues?: ApiValidationIssue[];
  currentRevision?: number;

  constructor(status: number, message: string, issues?: ApiValidationIssue[], currentRevision?: number) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.issues = issues;
    this.currentRevision = currentRevision;
  }
}

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
}

let cachedCsrfToken: string | null = null;

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const parts = document.cookie.split(';');
  for (const p of parts) {
    const [k, ...rest] = p.trim().split('=');
    if (k === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

export async function ensureCsrfToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh) {
    const cookieToken = readCookie('XSRF-TOKEN');
    if (cookieToken) {
      cachedCsrfToken = cookieToken;
      return cookieToken;
    }
    if (cachedCsrfToken) return cachedCsrfToken;
  }
  const res = await fetch('/api/auth/csrf', { credentials: 'include' });
  if (res.ok) {
    const data = (await res.json()) as { token?: string };
    const cookieVal = readCookie('XSRF-TOKEN');
    cachedCsrfToken = cookieVal ?? data.token ?? null;
    if (cachedCsrfToken) return cachedCsrfToken;
  }
  return '';
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit & { json?: unknown } = {},
): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(method);
  const headers = new Headers(init.headers);

  if (init.json !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  if (isMutating) {
    const token = await ensureCsrfToken();
    if (token) headers.set('X-XSRF-TOKEN', token);
  }

  let res = await fetch(path, {
    ...init,
    method,
    headers,
    credentials: 'include',
    body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
  });

  // If CSRF cookie rotated (403 on first mutation), refresh token once and retry
  if (res.status === 403 && isMutating) {
    const fresh = await ensureCsrfToken(true);
    if (fresh) {
      headers.set('X-XSRF-TOKEN', fresh);
      res = await fetch(path, {
        ...init,
        method,
        headers,
        credentials: 'include',
        body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
      });
    }
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const contentType = res.headers.get('content-type') ?? '';
  const isJson = contentType.includes('application/json');
  const payload = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    const msg = payload?.error ?? `Request failed (${res.status})`;
    throw new ApiClientError(res.status, msg, payload?.issues, payload?.currentRevision);
  }

  return payload as T;
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  try {
    return await apiRequest<AuthUser>('/api/auth/me');
  } catch (e) {
    if (e instanceof ApiClientError && e.status === 401) return null;
    throw e;
  }
}

export async function registerUser(email: string, password: string, displayName: string): Promise<AuthUser> {
  cachedCsrfToken = null;
  const user = await apiRequest<AuthUser>('/api/auth/register', {
    method: 'POST',
    json: { email, password, displayName },
  });
  await ensureCsrfToken(true);
  return user;
}

export async function loginUser(email: string, password: string): Promise<AuthUser> {
  cachedCsrfToken = null;
  const user = await apiRequest<AuthUser>('/api/auth/login', {
    method: 'POST',
    json: { email, password },
  });
  await ensureCsrfToken(true);
  return user;
}

export async function logoutUser(): Promise<void> {
  await apiRequest<void>('/api/auth/logout', { method: 'POST' });
  cachedCsrfToken = null;
}
