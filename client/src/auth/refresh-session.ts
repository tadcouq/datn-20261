import type { Session } from './session';

export async function refreshStoredSession(deps: {
  request: () => Promise<Response>;
  parseError: (response: Response) => Promise<Error & { status: number; code: string }>;
  clearSession: () => Promise<void>;
  saveSession: (session: Session) => Promise<void>;
}): Promise<Session> {
  const response = await deps.request();
  if (!response.ok) {
    const error = await deps.parseError(response);
    if (error.status === 401 && [
      'AUTH_REFRESH_INVALID', 'AUTH_REFRESH_EXPIRED', 'AUTH_REFRESH_REUSED'
    ].includes(error.code)) await deps.clearSession();
    throw error;
  }
  const session = (await response.json() as { data: Session }).data;
  await deps.saveSession(session);
  return session;
}
