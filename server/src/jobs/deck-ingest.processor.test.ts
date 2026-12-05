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
  fallback?: 'NONE' | 'CLAUDE_CLI';
  ocr?: (user: { id: string; email: string }, image: { mediaType: string; data: Buffer }) => Promise<string>;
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
  const numbers: Record<string, number> = { MAX_DECK_PAGES: 200, MATCH_MIN_OCR_CHARACTERS: 15 };
  const config = { get: (key: string) => (key === 'DECK_OCR_FALLBACK' ? options.fallback ?? 'NONE' : numbers[key] ?? `${key.toLowerCase()}`) };
  const ocr = { readImage: options.ocr ?? (async () => { throw new Error('ocr not expected'); }) };
  const processor = new DeckIngestProcessor(prisma as any, storage as any, config as any, ocr as any);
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

/** Tesseract `tsv` output: one level-5 row per word with its confidence. */
function tsv(text: string, conf = 92) {
  const header = 'level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext';
  const block = '1\t1\t0\t0\t0\t0\t0\t0\t100\t100\t-1\t';
  return [header, block, ...text.split(/\s+/).filter(Boolean).map((word, i) => `5\t1\t1\t1\t1\t${i + 1}\t0\t0\t10\t10\t${conf}\t${word}`)].join('\n') + '\n';
}

describe('DeckIngestProcessor.pageText', () => {
  const layer = 'Hồi quy tuyến tính: mô hình tối thiểu hóa sai số bình phương.';

  it('keeps the PDF text layer and never runs OCR when the page has text', async () => {
    const { processor, toolCalls } = harness({ runTool: async () => ({ stdout: `  ${layer}\n` }) });
    const page = await processor.pageText('/tmp/deck.pdf', 2, '/tmp/page-2.jpg');
    assert.deepEqual(page, { text: layer, textSource: 'PDF_TEXT' });
    assert.deepEqual(toolCalls.map((call) => call.command), ['pdftotext_bin']);
  });

  it('reads a scanned page (no text layer) with Tesseract from its rendered image', async () => {
    const { processor, toolCalls } = harness({
      runTool: async (command) => ({ stdout: command === 'tesseract_bin' ? tsv('Bài tập 3. Vẽ đồ thị hàm mất mát') : '\f' })
    });
    const page = await processor.pageText('/tmp/deck.pdf', 2, '/tmp/page-2.jpg');
    assert.deepEqual(page, { text: 'Bài tập 3. Vẽ đồ thị hàm mất mát', textSource: 'TESSERACT' });
    assert.deepEqual(toolCalls[1], { command: 'tesseract_bin', args: ['/tmp/page-2.jpg', '-', '-l', 'vie+eng', 'tsv'] });
  });

  it('falls back to Claude CLI for the deck owner when Tesseract still reads too little', async () => {
    const reads: any[] = [];
    const { processor } = harness({
      fallback: 'CLAUDE_CLI',
      ocr: async (user, image) => (reads.push({ user, image }), 'Bài tập 3. Vẽ đồ thị hàm mất mát theo w'),
      runTool: async (command) => ({ stdout: command === 'tesseract_bin' ? tsv('Bai') : '' })
    });
    const page = await processor.pageText('/tmp/deck.pdf', 1, '/tmp/page-1.jpg', { id: 'owner', email: 'a@b.c' }, Buffer.from('jpg'));
    assert.deepEqual(page, { text: 'Bài tập 3. Vẽ đồ thị hàm mất mát theo w', textSource: 'CLAUDE_CLI' });
    assert.deepEqual(reads, [{ user: { id: 'owner', email: 'a@b.c' }, image: { mediaType: 'image/jpeg', data: Buffer.from('jpg') } }]);
  });

  it('also asks Claude when Tesseract reads plenty of text but with low confidence (garbage from a blurred scan)', async () => {
    const garbage = '0% 806.f 8902046 16/8548 1 sẽ Pe rararm muewncns tbe a oe';
    const { processor } = harness({
      fallback: 'CLAUDE_CLI',
      ocr: async () => 'Bài tập 1. Cho tập dữ liệu gồm 5 điểm',
      runTool: async (command) => ({ stdout: command === 'tesseract_bin' ? tsv(garbage, 27) : '' })
    });
    assert.deepEqual(
      await processor.pageText('/tmp/d.pdf', 1, '/tmp/p.jpg', { id: 'owner', email: 'a@b.c' }, Buffer.from('jpg')),
      { text: 'Bài tập 1. Cho tập dữ liệu gồm 5 điểm', textSource: 'CLAUDE_CLI' }
    );
    const confident = harness({ fallback: 'CLAUDE_CLI', ocr: async () => { throw new Error('not expected'); },
      runTool: async (command) => ({ stdout: command === 'tesseract_bin' ? tsv(garbage, 80) : '' }) });
    assert.equal((await confident.processor.pageText('/tmp/d.pdf', 1, '/tmp/p.jpg', { id: 'owner', email: 'a@b.c' }, Buffer.from('jpg'))).textSource, 'TESSERACT');
  });

  it('keeps the Tesseract text when Claude is off, refused or fails', async () => {
    const short = { runTool: async (command: string) => ({ stdout: command === 'tesseract_bin' ? tsv('Bai tap') : '' }) };
    const owner = { id: 'owner', email: 'a@b.c' };
    const image = Buffer.from('jpg');
    let called = 0;
    const off = harness({ ...short, ocr: async () => (called++, 'x'.repeat(40)) });
    assert.deepEqual(await off.processor.pageText('/tmp/d.pdf', 1, '/tmp/p.jpg', owner, image), { text: 'Bai tap', textSource: 'TESSERACT' });
    assert.equal(called, 0);
    const refused = harness({ ...short, fallback: 'CLAUDE_CLI', ocr: async () => { throw new Error('TUTOR_NOT_ENABLED'); } });
    assert.deepEqual(await refused.processor.pageText('/tmp/d.pdf', 1, '/tmp/p.jpg', owner, image), { text: 'Bai tap', textSource: 'TESSERACT' });
  });

  it('keeps ingest going with the empty text layer when Tesseract is missing or fails', async () => {
    const { processor } = harness({
      runTool: async (command) => {
        if (command === 'tesseract_bin') throw Object.assign(new Error('spawn tesseract ENOENT'), { code: 'ENOENT' });
        return { stdout: '' };
      }
    });
    assert.deepEqual(await processor.pageText('/tmp/deck.pdf', 1, '/tmp/page-1.jpg'), { text: '', textSource: 'PDF_TEXT' });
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
    const processor = new DeckIngestProcessor({} as any, {} as any, { get: () => 15 } as any, {} as any);

    assert.equal(await processor.rematchPendingCaptures(database as any, 'week'), 1);
    assert.equal(updates.length, 1);
    assert.deepEqual(updates[0].where, { id: 'c-match', matchStatus: 'PENDING' });
    assert.equal(updates[0].data.matchStatus, 'SUGGESTED');
    assert.ok(updates[0].data.matchScore > 0);
    assert.equal(updates[0].data.slideId, undefined);
  });
});
