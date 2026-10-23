import assert from 'node:assert/strict';
import { it } from 'node:test';
import { withServerOperation, withServerSwitch } from './server-runtime';
it('blocks switching throughout nested requests and queue processing, then releases', async () => {
  await withServerOperation(async () => {
    await withServerOperation(async () => undefined);
    await assert.rejects(withServerSwitch(async () => undefined), /Đang kết nối/);
  });
  await withServerSwitch(async () => {
    await assert.rejects(withServerOperation(async () => undefined), /Đang đổi/);
    await assert.rejects(withServerSwitch(async () => undefined), /Đang kết nối/);
  });
  await assert.rejects(withServerOperation(async () => { throw new Error('network'); }));
  await withServerSwitch(async () => undefined);
  await assert.rejects(withServerSwitch(async () => { throw new Error('storage'); }));
  await withServerOperation(async () => undefined);
});
