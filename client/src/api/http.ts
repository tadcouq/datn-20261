import { clearSession, getSession, saveSession, type Session } from '../auth/session';

const baseUrl = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:3000/v1';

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
  const response = await fetch(`${baseUrl}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken })
  });
  if (!response.ok) {
    await clearSession();
    throw await parseError(response);
  }
  const session = (await response.json() as Envelope<Session>).data;
  await saveSession(session);
  return session;
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  retry = true
): Promise<T> {
  const session = await getSession();
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  if (session) headers.set('Authorization', `Bearer ${session.accessToken}`);

  const response = await fetch(`${baseUrl}${path}`, { ...init, headers });
  if (response.ok) return (await response.json() as Envelope<T>).data;

  const error = await parseError(response);
  if (retry && session && error.status === 401 && error.code === 'AUTH_ACCESS_EXPIRED') {
    refreshPromise ??= rotateSession(session.refreshToken).finally(() => { refreshPromise = null; });
    await refreshPromise;
    return apiRequest<T>(path, init, false);
  }
  throw error;
}
