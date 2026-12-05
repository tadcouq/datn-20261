import assert from 'node:assert/strict';
import { it } from 'node:test';
import type { CardGeneration, SubmitDeviceDrafts } from '../api/cards';
import { runDeviceGeneration, runDeviceGenerations, type DeviceRunnerDeps } from './device-card-runner';

const week = { id: 'w1', index: 1, title: 'Tuần 1', course: { id: 'c1', title: 'XSTK', code: null } };
const generation = (patch: Partial<CardGeneration> = {}): CardGeneration => ({
  jobId: 'job-1', captureId: 'cap-1', slideId: null, slideIndex: null, weekId: 'w1', takenAt: '2026-11-01T00:00:00Z', status: 'QUEUED',
  attempts: 0, errorCode: null, errorMessage: null, createdAt: '2026-11-01T00:00:00Z', runsOnDevice: true, week, ...patch
});

function fakeDeps(overrides: Partial<DeviceRunnerDeps> = {}) {
  const submitted: SubmitDeviceDrafts[] = [];
  const deps: DeviceRunnerDeps = {
    getCardSource: async (captureId) => ({
      captureId, jobId: 'job-1', slideText: 'Định lý Bayes', ocrText: '', existingFronts: [], maxCards: 3, runtime: 'ON_DEVICE', promptVersion: 'cards-v1-device'
    }),
    submitDeviceDrafts: async (_captureId, body) => { submitted.push(body); return {}; },
    availability: async () => ({ available: true, reason: null, supportsVietnamese: true }),
    generate: async () => [{ front: ' Bayes? ', back: 'P(A|B)', sourceQuote: 'Định lý Bayes' }],
    ...overrides
  };
  return { deps, submitted };
}

it('generates on the device and submits the cleaned cards', async () => {
  const { deps, submitted } = fakeDeps();
  assert.equal(await runDeviceGeneration(deps, generation()), 'submitted');
  assert.deepEqual(submitted, [{ jobId: 'job-1', runtime: 'ON_DEVICE', cards: [{ front: 'Bayes?', back: 'P(A|B)', sourceQuote: 'Định lý Bayes' }] }]);
});

it('reports unavailability and model errors as failed jobs', async () => {
  const unavailable = fakeDeps({ availability: async () => ({ available: false, reason: 'appleIntelligenceNotEnabled', supportsVietnamese: false }) });
  assert.equal(await runDeviceGeneration(unavailable.deps, generation()), 'failed');
  assert.equal('errorCode' in unavailable.submitted[0]! && unavailable.submitted[0].errorCode, 'APPLE_AI_UNAVAILABLE');

  const guardrail = fakeDeps({ generate: async () => { throw Object.assign(new Error('unsafe'), { code: 'APPLE_AI_GUARDRAIL' }); } });
  assert.equal(await runDeviceGeneration(guardrail.deps, generation()), 'failed');
  assert.deepEqual(guardrail.submitted, [{ jobId: 'job-1', runtime: 'ON_DEVICE', errorCode: 'APPLE_AI_GUARDRAIL', message: 'unsafe' }]);
});

it('skips stale jobs and keeps the job open on network errors', async () => {
  const replaced = fakeDeps({ getCardSource: async (captureId) => ({
    captureId, jobId: 'job-2', slideText: '', ocrText: 'x', existingFronts: [], maxCards: 3, runtime: 'ON_DEVICE', promptVersion: 'v'
  }) });
  assert.equal(await runDeviceGeneration(replaced.deps, generation()), 'stale');
  assert.equal(replaced.submitted.length, 0);

  const conflict = fakeDeps({ submitDeviceDrafts: async () => { throw Object.assign(new Error('stale'), { code: 'CARD_GENERATION_STALE' }); } });
  assert.equal(await runDeviceGeneration(conflict.deps, generation()), 'stale');

  const offline = fakeDeps({ getCardSource: async () => { throw new TypeError('Network request failed'); } });
  assert.equal(await runDeviceGeneration(offline.deps, generation()), 'error');
});

it('runs only open on-device jobs, one after another', async () => {
  const { deps, submitted } = fakeDeps();
  const outcomes = await runDeviceGenerations(deps, [
    generation(),
    generation({ jobId: 'job-server', runsOnDevice: false }),
    generation({ jobId: 'job-done', status: 'FAILED' })
  ]);
  assert.deepEqual(outcomes, ['submitted']);
  assert.equal(submitted.length, 1);
});

it('runs Private Cloud Compute when the server asks for it and labels the result', async () => {
  const runtimes: string[] = [];
  const { deps, submitted } = fakeDeps({
    getCardSource: async (captureId) => ({
      captureId, jobId: 'job-1', slideText: 'Định lý Bayes', ocrText: '', existingFronts: [], maxCards: 3, runtime: 'PCC', promptVersion: 'cards-v1-pcc'
    }),
    availability: async (runtime) => { runtimes.push(`check:${runtime}`); return { available: true, reason: null, supportsVietnamese: true }; },
    generate: async (runtime) => { runtimes.push(`run:${runtime}`); return [{ front: 'Bayes?', back: 'P(A|B)', sourceQuote: 'Định lý Bayes' }]; }
  });
  assert.equal(await runDeviceGeneration(deps, generation()), 'submitted');
  assert.deepEqual(runtimes, ['check:PCC', 'run:PCC']);
  assert.equal(submitted[0]!.runtime, 'PCC');

  const quota = fakeDeps({
    getCardSource: async (captureId) => ({
      captureId, jobId: 'job-1', slideText: 'x', ocrText: '', existingFronts: [], maxCards: 3, runtime: 'PCC', promptVersion: 'cards-v1-pcc'
    }),
    generate: async () => { throw Object.assign(new Error('quota'), { code: 'APPLE_PCC_QUOTA' }); }
  });
  assert.equal(await runDeviceGeneration(quota.deps, generation()), 'failed');
  assert.deepEqual(quota.submitted, [{ jobId: 'job-1', runtime: 'PCC', errorCode: 'APPLE_PCC_QUOTA', message: 'quota' }]);
});

it('never runs a slide job on the device', async () => {
  let asked = false;
  const { deps } = fakeDeps({ getCardSource: async () => { asked = true; throw new Error('not for slides'); } });
  assert.equal(await runDeviceGeneration(deps, generation({ captureId: null, slideId: 's1', slideIndex: 2 })), 'stale');
  assert.equal(asked, false);
});
