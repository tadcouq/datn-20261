import assert from 'node:assert/strict';
import { it } from 'node:test';
import { getSession, saveSession, clearSession, type Session } from '../auth/session.web';

it('web session survives reads, clears on logout, and rejects corrupt storage', async () => {
  const data = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key)
  } });
  try {
    const session: Session = { accessToken: 'access', refreshToken: 'refresh', tokenType: 'Bearer', expiresIn: 600, user: { id: 'user', email: 'test@example.com', displayName: null } };
    assert.equal(await getSession(), null);
    await saveSession(session);
    assert.deepEqual(await getSession(), session);
    await clearSession();
    assert.equal(await getSession(), null);
    for (const value of ['{', 'null', '{}', '{"accessToken":123}']) {
      data.set('studysnap.session.v1', value);
      assert.equal(await getSession(), null);
      assert.equal(data.size, 0);
    }
  } finally {
    if (original) Object.defineProperty(globalThis, 'sessionStorage', original);
    else Reflect.deleteProperty(globalThis, 'sessionStorage');
  }
});
