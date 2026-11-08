import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { describe, it } from 'node:test';
import { TutorController } from './tutor.controller';

describe('TutorController SSE', () => {
  it('cleans up when the client disconnects while the subscription is still being set up', async () => {
    let unsubscribed = false;
    let release!: () => void;
    const tutor: any = {
      subscribe: async () => {
        await new Promise<void>((resolve) => (release = resolve));
        return () => { unsubscribed = true; };
      }
    };
    const req = new EventEmitter();
    const writes: string[] = [];
    const res: any = { status: () => res, set: () => res, flushHeaders: () => undefined, write: (chunk: string) => writes.push(chunk), end: () => undefined };
    const controller = new TutorController(tutor);
    const pending = controller.events({ id: 'u', email: 'e' } as any, 'id', undefined, req as any, res);
    req.emit('close');
    release();
    await pending;
    assert.equal(unsubscribed, true);
    assert.equal(writes.length, 0);
  });
});
