import { withServerOperation } from '../settings/server-runtime';
import { apiRequest } from './http';
import { clearSession, getSession, saveSession, type Session } from '../auth/session';
import { claimLocalDataFor, clearLocalAccountData } from '../auth/local-account-data';

export async function login(email: string, password: string): Promise<Session> {
  return withServerOperation(async () => {
    const session = await apiRequest<Session>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    await claimLocalDataFor(session.user.id);
    await saveSession(session);
    return session;
  });
}

export async function register(
  displayName: string,
  email: string,
  password: string
): Promise<Session> {
  return withServerOperation(async () => {
    const session = await apiRequest<Session>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ displayName, email, password })
    });
    await claimLocalDataFor(session.user.id);
    await saveSession(session);
    return session;
  });
}

export async function logout(): Promise<void> {
  return withServerOperation(async () => {
    const session = await getSession();
    if (session) {
      await apiRequest('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken: session.refreshToken })
      }, false).catch(() => undefined);
    }
    await clearSession();
    await clearLocalAccountData();
  });
}

export async function deleteAccount(password: string): Promise<void> {
  return withServerOperation(async () => {
    await apiRequest<{ deleted: true }>('/auth/account', {
      method: 'DELETE',
      body: JSON.stringify({ password })
    });
    await clearSession();
    await clearLocalAccountData();
  });
}
