import assert from 'node:assert/strict';
import { it } from 'node:test';
import { refreshStoredSession } from './refresh-session';
import type { Session } from './session';

function storage() {
  let clears = 0;
  const saved: Session[] = [];
  return {
    get clears() { return clears; }, saved,
    clearSession: async () => { clears++; },
    saveSession: async (session: Session) => { saved.push(session); },
    parseError: async (response: Response) => Object.assign(new Error('refresh failed'), {
      status: response.status, code: await response.text()
    })
  };
}

it('refresh preserves credentials on network, rate-limit, server and unrecognized auth errors', async () => {
  for (const [status, code] of [[503, 'UNAVAILABLE'], [429, 'RATE_LIMITED'], [401, 'HTTP_401']] as const) {
    const store = storage();
    await assert.rejects(refreshStoredSession({ ...store, request: async () => new Response(code, { status }) }));
    assert.equal(store.clears, 0);
    assert.deepEqual(store.saved, []);
  }
  const store = storage();
  await assert.rejects(refreshStoredSession({ ...store, request: async () => { throw new Error('offline'); } }));
  assert.equal(store.clears, 0);
});

it('refresh clears credentials only when the API confirms the refresh token is unusable', async () => {
  for (const code of ['AUTH_REFRESH_INVALID', 'AUTH_REFRESH_EXPIRED', 'AUTH_REFRESH_REUSED']) {
    const store = storage();
    await assert.rejects(refreshStoredSession({ ...store, request: async () => new Response(code, { status: 401 }) }));
    assert.equal(store.clears, 1);
    assert.deepEqual(store.saved, []);
  }
});

it('refresh persists the replacement session before returning it', async () => {
  const store = storage();
  const session: Session = { accessToken: 'new-access', refreshToken: 'new-refresh', expiresIn: 60, tokenType: 'Bearer', user: { id: 'user', email: 'test@example.com', displayName: null } };
  const result = await refreshStoredSession({ ...store, request: async () => Response.json({ data: session }) });
  assert.deepEqual(result, session);
  assert.deepEqual(store.saved, [session]);
  assert.equal(store.clears, 0);
});
