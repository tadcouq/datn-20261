import assert from 'node:assert/strict';
import { it } from 'node:test';
import { readGroupScreen } from './group-screen';
import type { Session } from '../auth/session';

const session: Session = { accessToken: 'access', refreshToken: 'refresh', expiresIn: 60, tokenType: 'Bearer', user: { id: 'user', email: 'test@example.com', displayName: null } };
const offline = async (): Promise<never> => { throw new Error('offline'); };

it('group loading distinguishes unreadable session storage from signed out', async () => {
  let requests = 0;
  const listGroups = async () => { requests++; return []; };
  assert.deepEqual(await readGroupScreen({ getSession: offline, listGroups }), { status: 'session-error' });
  assert.deepEqual(await readGroupScreen({ getSession: async () => null, listGroups }), { status: 'signed-out' });
  assert.equal(requests, 0);
});

it('offline groups retain the account, and retry can return a real empty list', async () => {
  assert.deepEqual(await readGroupScreen({ getSession: async () => session, listGroups: offline }), { status: 'groups-error', session });
  assert.deepEqual(await readGroupScreen({ getSession: async () => session, listGroups: async () => [] }), { status: 'ready', session, groups: [] });
});

it('group failure shows login only when the session was actually cleared', async () => {
  let reads = 0;
  assert.deepEqual(await readGroupScreen({ getSession: async () => ++reads === 1 ? session : null, listGroups: offline }), { status: 'signed-out' });
  reads = 0;
  assert.deepEqual(await readGroupScreen({ getSession: async () => ++reads === 1 ? session : offline(), listGroups: offline }), { status: 'groups-error', session });
});
