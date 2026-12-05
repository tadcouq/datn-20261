import { clearSession, getSession, saveSession, type Session } from '../auth/session';
import { refreshStoredSession } from '../auth/refresh-session';

import { getApiBaseUrl } from '../settings/developer';
import { rebaseMediaUrls } from './media-url';
import { withServerOperation } from '../settings/server-runtime';

interface Envelope<T> {
  data: T;
  traceId: string;
}

interface ErrorEnvelope {
  error?: { code?: string; message?: string };
  traceId?: string;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly traceId?: string
  ) {
    super(message);
  }
}

let refreshPromise: Promise<Session> | null = null;

async function parseError(response: Response): Promise<ApiError> {
  const body = await response.json().catch(() => ({})) as ErrorEnvelope;
  return new ApiError(
    response.status,
    body.error?.code ?? `HTTP_${response.status}`,
    body.error?.message ?? 'Không thể kết nối tới StudySnap.',
    body.traceId
  );
}

async function rotateSession(refreshToken: string): Promise<Session> {
  const baseUrl = await getApiBaseUrl();
  return refreshStoredSession({
    request: () => fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken })
    }),
    parseError,
    clearSession,
    saveSession
  });
}

/** Rotates the stored session once, sharing an in-flight rotation; callers retry their own request. */
export async function refreshAccessToken(refreshToken: string): Promise<Session> {
  refreshPromise ??= rotateSession(refreshToken).finally(() => { refreshPromise = null; });
  return refreshPromise;
}

export { parseError };

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  retry = true
): Promise<T> {
  return withServerOperation(async () => {
    const baseUrl = await getApiBaseUrl();
    const session = await getSession();
    const headers = new Headers(init.headers);
    if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
    if (session) headers.set('Authorization', `Bearer ${session.accessToken}`);

    const response = await fetch(`${baseUrl}${path}`, { ...init, headers });
    if (response.status === 204) return undefined as T;
    if (response.ok) return rebaseMediaUrls((await response.json() as Envelope<T>).data, baseUrl);

    const error = await parseError(response);
    if (retry && session && error.status === 401 && error.code === 'AUTH_ACCESS_EXPIRED') {
      await refreshAccessToken(session.refreshToken);
      return apiRequest<T>(path, init, false);
    }
    throw error;
  });
}
