import { publishAuthState } from './auth-state';
import type { Session } from './session';
export type { Session } from './session';

const SESSION_KEY = 'studysnap.session.v1';
// Tab-scoped storage: survives reload, cleared when the tab closes.
// Browser storage is not a secure enclave; never reuse native SecureStore here.
export async function getSession(): Promise<Session | null> {
  const value = sessionStorage.getItem(SESSION_KEY);
  if (!value) return null;
  try {
    const session = JSON.parse(value) as Session;
    if (typeof session.accessToken !== 'string' || typeof session.refreshToken !== 'string' ||
        session.tokenType !== 'Bearer' || typeof session.user?.id !== 'string') throw new Error('Invalid session');
    return session;
  } catch {
    await clearSession();
    return null;
  }
}
export async function saveSession(session: Session): Promise<void> {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}
export async function clearSession(): Promise<void> {
  sessionStorage.removeItem(SESSION_KEY);
  publishAuthState(false);
}
