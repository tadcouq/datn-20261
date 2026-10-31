import assert from 'node:assert/strict';
import { it } from 'node:test';
import { singleFlight } from './single-flight';

it('shares one in-flight run between overlapping callers', async () => {
  let calls = 0;
  let release!: () => void;
  const flight = singleFlight(() => {
    calls += 1;
    return new Promise<number>((resolve) => { release = () => resolve(calls); });
  });

  const first = flight.run();
  const second = flight.run();
  assert.equal(first, second);
  release();
  assert.deepEqual(await Promise.all([first, second]), [1, 1]);

  const third = flight.run();
  release();
  assert.equal(await third, 2);
});

it('starts a fresh run after a failure and idle() never rejects', async () => {
  let calls = 0;
  const flight = singleFlight(async () => {
    calls += 1;
    if (calls === 1) throw new Error('network');
    return calls;
  });

  const failed = flight.run();
  await flight.idle();
  await assert.rejects(failed, /network/);
  assert.equal(await flight.run(), 2);
});
