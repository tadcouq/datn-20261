import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TutorPreferenceController } from './tutor-preference.controller';

const user = { id: 'u', email: 'member@example.com' } as any;

function setup(offered: boolean, optedIn = false) {
  const state = { optedIn };
  const prisma: any = { user: { update: async ({ data }: any) => { state.optedIn = data.tutorOptIn; } } };
  const gate: any = { access: async () => ({ offered, optedIn: state.optedIn }) };
  return { controller: new TutorPreferenceController(prisma, gate), state };
}

describe('TutorPreferenceController', () => {
  it('reports whether the host offers the tutor and whether the caller opted in', async () => {
    assert.deepEqual(await setup(true, true).controller.get(user), { offered: true, optedIn: true });
  });

  it('refuses opting in while the host has not opened the tutor', async () => {
    const { controller, state } = setup(false);
    await assert.rejects(controller.set(user, { enabled: true }), (e: any) => e.getStatus() === 403 && e.response?.code === 'TUTOR_NOT_OFFERED');
    assert.equal(state.optedIn, false);
  });

  it('opts in when offered, and always allows opting out', async () => {
    const on = setup(true);
    assert.deepEqual(await on.controller.set(user, { enabled: true }), { offered: true, optedIn: true });
    const off = setup(false, true);
    assert.deepEqual(await off.controller.set(user, { enabled: false }), { offered: false, optedIn: false });
  });
});
