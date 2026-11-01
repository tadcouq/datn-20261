import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LlmError, type LlmPort } from '../ai/llm.types';
import { CardGenerationProcessor } from './card-generation.processor';

const data = { processingJobId: 'job-1', captureId: 'capture-1' };
const reply = JSON.stringify({
  cards: [
    { front: 'Hồi quy dự đoán gì?', back: 'Biến liên tục', sourceQuote: 'dự đoán biến liên tục' },
    { front: 'Câu đã có', back: 'x', sourceQuote: 'không có' },
    { front: 'MSE đo gì?', back: 'Sai số bình phương', sourceQuote: 'bịa ra' }
  ]
});

function harness(options: {
  job?: Record<string, unknown> | null;
  capture?: Record<string, unknown> | null;
  llm?: LlmPort;
  resolved?: unknown;
  claim?: number;
  existing?: Array<{ front: string; captureId: string | null; state: string }>;
} = {}) {
  const jobUpdates: any[] = [];
  const created: any[] = [];
  const deleted: any[] = [];
  const job = options.job === undefined ? { id: 'job-1', status: 'QUEUED' } : options.job;
  const capture = options.capture === undefined
    ? {
        id: 'capture-1', ownerId: 'owner', weekId: 'week', slideId: 'slide', matchStatus: 'CONFIRMED',
        ocrText: 'Hàm mất mát MSE', slide: { text: 'Hồi quy tuyến tính dự đoán biến liên tục.' }
      }
    : options.capture;
  const prisma: any = {
    processingJob: {
      findUnique: async () => job,
      update: async ({ data: patch }: any) => { jobUpdates.push(patch); return patch; },
      updateMany: async ({ where, data: patch }: any) => {
        jobUpdates.push({ where, ...patch });
        return { count: patch.status === 'SUCCEEDED' ? options.claim ?? 1 : 1 };
      }
    },
    capture: { findUnique: async () => capture },
    card: {
      findMany: async () => options.existing ?? [{ front: 'câu đã có', captureId: 'other', state: 'ACCEPTED' }],
      deleteMany: async (args: any) => { deleted.push(args); return { count: 1 }; },
      createMany: async ({ data: rows }: any) => { created.push(...rows); return { count: rows.length }; }
    },
    $transaction: async (action: any) => action(prisma)
  };
  const llm: LlmPort = options.llm ?? { complete: async () => ({ text: reply, usage: { inputTokens: 50, outputTokens: 20 } }) };
  const ai: any = {
    resolve: async () => options.resolved === undefined
      ? { source: 'USER', config: { provider: 'ANTHROPIC', model: 'claude-opus-5-5', apiKey: 'sk-secret' } }
      : options.resolved,
    create: () => llm
  };
  return { processor: new CardGenerationProcessor(prisma, ai), jobUpdates, created, deleted };
}

describe('CardGenerationProcessor', () => {
  it('replaces drafts with deduplicated cards and records usage', async () => {
    const { processor, jobUpdates, created, deleted } = harness();
    await processor.process(data);

    assert.equal(jobUpdates[0].status, 'RUNNING');
    assert.deepEqual(deleted[0].where, { captureId: 'capture-1', state: 'DRAFT' });
    assert.deepEqual(created.map((card) => [card.front, card.flag]), [
      ['Hồi quy dự đoán gì?', 'OK'],
      ['MSE đo gì?', 'SUSPECT']
    ]);
    assert.equal(created[0].promptVersion, 'cards-v1');
    assert.equal(created[0].generator, 'ANTHROPIC:claude-opus-5-5');
    assert.equal(created[0].slideId, 'slide');
    const done = jobUpdates.find((update) => update.status === 'SUCCEEDED');
    assert.equal(done.usage.inputTokens, 50);
    assert.equal(done.usage.cards, 2);
    assert.ok(!JSON.stringify(jobUpdates).includes('sk-secret'));
  });

  it('skips cancelled and finished jobs', async () => {
    for (const status of ['CANCELLED', 'SUCCEEDED']) {
      const { processor, jobUpdates } = harness({ job: { id: 'job-1', status } });
      await processor.process(data);
      assert.equal(jobUpdates.length, 0);
    }
  });

  it('discards a result when the job was cancelled meanwhile', async () => {
    const { processor, created, deleted } = harness({ claim: 0 });
    await processor.process(data);
    assert.equal(created.length, 0);
    assert.equal(deleted.length, 0);
  });

  it('fails permanently without a provider', async () => {
    const { processor, jobUpdates } = harness({ resolved: null });
    await assert.rejects(processor.process(data, { attemptsMade: 0, maxAttempts: 3 }), (error: any) => error.name === 'UnrecoverableError');
    assert.equal(jobUpdates.at(-1).status, 'FAILED');
    assert.equal(jobUpdates.at(-1).errorCode, 'AI_PROVIDER_NOT_CONFIGURED');
  });

  it('fails permanently on auth errors but requeues rate limits until the last attempt', async () => {
    const auth = harness({ llm: { complete: async () => { throw new LlmError('AI_PROVIDER_AUTH_FAILED', 'API key bị từ chối (401)'); } } });
    await assert.rejects(auth.processor.process(data, { attemptsMade: 0, maxAttempts: 3 }), (error: any) => error.name === 'UnrecoverableError');
    assert.equal(auth.jobUpdates.at(-1).errorCode, 'AI_PROVIDER_AUTH_FAILED');

    const limited = { complete: async () => { throw new LlmError('AI_PROVIDER_RATE_LIMITED', '429'); } };
    const early = harness({ llm: limited });
    await assert.rejects(early.processor.process(data, { attemptsMade: 0, maxAttempts: 3 }));
    assert.equal(early.jobUpdates.at(-1).status, 'QUEUED');

    const last = harness({ llm: limited });
    await assert.rejects(last.processor.process(data, { attemptsMade: 2, maxAttempts: 3 }));
    assert.equal(last.jobUpdates.at(-1).status, 'FAILED');
  });

  it('never stores messages of unknown errors', async () => {
    const { processor, jobUpdates } = harness({ llm: { complete: async () => { throw new Error('boom sk-secret'); } } });
    await assert.rejects(processor.process(data, { attemptsMade: 0, maxAttempts: 1 }));
    assert.equal(jobUpdates.at(-1).errorCode, 'CARD_GENERATION_FAILED');
    assert.ok(!JSON.stringify(jobUpdates).includes('sk-secret'));
  });

  it('refuses captures that are not confirmed or have no text', async () => {
    const pending = harness({ capture: { id: 'capture-1', matchStatus: 'SUGGESTED', ocrText: 'x', slide: null } });
    await assert.rejects(pending.processor.process(data));
    assert.equal(pending.jobUpdates.at(-1).errorCode, 'CARD_CAPTURE_NOT_CONFIRMED');

    const empty = harness({ capture: { id: 'capture-1', matchStatus: 'NONE', ocrText: '  ', slide: null } });
    await assert.rejects(empty.processor.process(data));
    assert.equal(empty.jobUpdates.at(-1).errorCode, 'CARD_SOURCE_EMPTY');
  });
});
