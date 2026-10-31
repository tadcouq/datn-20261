import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { UnrecoverableError } from 'bullmq';
import { DeckIngestProcessor } from './deck-ingest.processor';

const jobId = 'bf4470b5-71cb-4d92-ae50-0150fc9ad051';
const deckId = '2907479c-67b6-45ae-a7d1-90a320fab919';
const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

function harness(options: {
  mimeType?: string;
  storageGet?: () => Promise<Buffer>;
  runTool?: (command: string, args: string[]) => Promise<{ stdout: string }>;
} = {}) {
  const jobUpdates: any[] = [];
  const deckUpdates: any[] = [];
  const record = (target: any[]) => async (input: any) => { target.push(input); return {}; };
  const prisma = {
    processingJob: {
      findUnique: async () => ({ id: jobId, ownerId: 'owner', status: 'QUEUED' }),
      update: record(jobUpdates),
      updateMany: record(jobUpdates),
      findMany: async () => []
    },
    deck: {
      findUnique: async () => ({
        id: deckId,
        weekId: 'week',
        sourceKey: 'source',
        mimeType: options.mimeType ?? 'application/pdf'
      }),
      update: record(deckUpdates),
      updateMany: record(deckUpdates)
    },
    $transaction: async (operations: any) => (
      typeof operations === 'function' ? operations(prisma) : Promise.all(operations)
    )
  };
  const storage = {
    get: options.storageGet ?? (async () => Buffer.from('%PDF-1.7')),
    put: async () => undefined,
    delete: async () => undefined
  };
  const config = { get: (key: string) => (key === 'MAX_DECK_PAGES' ? 200 : `${key.toLowerCase()}`) };
  const processor = new DeckIngestProcessor(prisma as any, storage as any, config as any);
  const toolCalls: Array<{ command: string; args: string[] }> = [];
  Object.defineProperty(processor, 'runTool', {
    value: async (command: string, args: string[]) => {
      toolCalls.push({ command, args });
      return options.runTool ? options.runTool(command, args) : { stdout: '' };
    }
  });
  return { processor, jobUpdates, deckUpdates, toolCalls };
}

describe('DeckIngestProcessor retry lifecycle', () => {
  it('requeues a transient failure instead of marking the deck FAILED before the last attempt', async () => {
    const { processor, jobUpdates, deckUpdates } = harness({
      storageGet: async () => { throw new Error('MinIO timeout'); }
    });

    await assert.rejects(
      processor.process({ processingJobId: jobId, deckId }, { attemptsMade: 0, maxAttempts: 3 }),
      /MinIO timeout/
    );

    const last = jobUpdates.at(-1);
    assert.equal(last.data.status, 'QUEUED');
    assert.equal(last.data.errorCode, 'DECK_INGEST_FAILED');
    assert.ok(deckUpdates.every((update) => update.data.status !== 'FAILED'));
  });

  it('marks the deck and job FAILED on the last attempt', async () => {
    const { processor, jobUpdates, deckUpdates } = harness({
      storageGet: async () => { throw new Error('MinIO timeout'); }
    });

    await assert.rejects(
      processor.process({ processingJobId: jobId, deckId }, { attemptsMade: 2, maxAttempts: 3 }),
      /MinIO timeout/
    );

    assert.equal(jobUpdates.at(-1).data.status, 'FAILED');
    assert.equal(deckUpdates.at(-1).data.status, 'FAILED');
  });

  it('fails deterministic document errors immediately without BullMQ retries', async () => {
    const { processor, jobUpdates, deckUpdates } = harness({
      runTool: async () => ({ stdout: 'Title: broken\n' })
    });

    await assert.rejects(
      processor.process({ processingJobId: jobId, deckId }, { attemptsMade: 0, maxAttempts: 3 }),
      (error: unknown) => error instanceof UnrecoverableError && /DECK_INVALID_PDF/.test(error.message)
    );

    assert.equal(jobUpdates.at(-1).data.status, 'FAILED');
    assert.equal(deckUpdates.at(-1).data.errorCode, 'DECK_INVALID_PDF');
  });
});

describe('DeckIngestProcessor LibreOffice isolation', () => {
  it('converts PPTX with a per-job LibreOffice profile inside the job temp directory', async () => {
    const { processor, toolCalls } = harness({
      mimeType: PPTX_MIME,
      runTool: async () => ({ stdout: '' })
    });

    await assert.rejects(
      processor.process({ processingJobId: jobId, deckId }, { attemptsMade: 0, maxAttempts: 1 })
    );

    const convert = toolCalls.find((call) => call.args.includes('--convert-to'));
    assert.ok(convert);
    const profile = convert.args.find((arg) => arg.startsWith('-env:UserInstallation=file://'));
    assert.ok(profile, 'missing -env:UserInstallation');
    const outdir = convert.args[convert.args.indexOf('--outdir') + 1]!;
    assert.ok(profile.includes(outdir), 'profile must live in the per-job temp directory');
  });
});

describe('DeckIngestProcessor.markFailed', () => {
  it('only overwrites non-terminal rows so a stalled-job report cannot clobber success', async () => {
    const { processor, jobUpdates, deckUpdates } = harness();

    await processor.markFailed(jobId, deckId, 'DECK_WORKER_STALLED', 'stalled');

    assert.deepEqual(jobUpdates[0].where, { id: jobId, status: { in: ['QUEUED', 'RUNNING'] } });
    assert.deepEqual(deckUpdates[0].where, { id: deckId, status: { in: ['UPLOADED', 'PROCESSING'] } });
  });
});

describe('DeckIngestProcessor.reconcileOrphans', () => {
  it('fails old QUEUED/RUNNING jobs that no longer exist in the queue', async () => {
    const { processor, jobUpdates, deckUpdates } = harness();
    const old = new Date(Date.now() - 60 * 60 * 1000);
    let query: any;
    Object.assign((processor as any).prisma.processingJob, {
      findMany: async (input: any) => {
        query = input;
        return [
          { id: jobId, refId: deckId, createdAt: old },
          { id: 'still-queued', refId: 'other-deck', createdAt: old }
        ];
      }
    });

    const failed = await processor.reconcileOrphans(async (id) => id === 'still-queued');

    assert.equal(failed, 1);
    assert.deepEqual(query.where.status, { in: ['QUEUED', 'RUNNING'] });
    assert.ok(query.where.createdAt.lt instanceof Date);
    assert.equal(jobUpdates.length, 1);
    assert.equal(jobUpdates[0].data.errorCode, 'DECK_JOB_LOST');
    assert.equal(deckUpdates[0].where.id, deckId);
  });
});

describe('DeckIngestProcessor.rematchPendingCaptures', () => {
  it('suggests slides for PENDING captures of the week without confirming them', async () => {
    const updates: any[] = [];
    const database = {
      capture: {
        findMany: async (query: any) => {
          assert.deepEqual(query.where, { weekId: 'week', matchStatus: 'PENDING', ocrText: { not: '' } });
          return [
            { id: 'c-match', ocrText: 'hồi quy tuyến tính sai số bình phương' },
            { id: 'c-miss', ocrText: 'nhiếp ảnh phong cảnh ban đêm' }
          ];
        },
        updateMany: async (input: any) => { updates.push(input); return { count: 1 }; }
      },
      slide: {
        findMany: async () => [{ id: 's1', text: 'Hồi quy tuyến tính tối thiểu hóa tổng sai số bình phương.' }]
      }
    };
    const processor = new DeckIngestProcessor({} as any, {} as any, { get: () => 15 } as any);

    assert.equal(await processor.rematchPendingCaptures(database as any, 'week'), 1);
    assert.equal(updates.length, 1);
    assert.deepEqual(updates[0].where, { id: 'c-match', matchStatus: 'PENDING' });
    assert.equal(updates[0].data.matchStatus, 'SUGGESTED');
    assert.ok(updates[0].data.matchScore > 0);
    assert.equal(updates[0].data.slideId, undefined);
  });
});
