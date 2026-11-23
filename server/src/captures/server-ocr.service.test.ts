import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { TutorRuntimeStart } from '../ai/tutor-runtime/types';
import { ServerOcrService } from './server-ocr.service';

const user = { id: 'owner', email: 'a@b.c' };
const image = { mimetype: 'image/jpeg', buffer: Buffer.from('jpeg-bytes') } as Express.Multer.File;

function harness(options: { offered?: boolean; optedIn?: boolean; status?: string; result?: { ok: boolean; text: string; authError?: boolean } } = {}) {
  const started: TutorRuntimeStart[] = [];
  const sent: { text: string; images?: unknown[] }[] = [];
  let invalidated = 0;
  let aborted = 0;
  const runtime = {
    id: 'CLAUDE_CLI',
    enabled: () => true,
    readiness: async () => ({ status: options.status ?? 'ready', message: null }),
    invalidate: () => { invalidated++; },
    start: async (start: TutorRuntimeStart) => {
      started.push(start);
      return {
        alive: true,
        stderrTail: '',
        sendUser: (text: string, images?: unknown[]) => {
          sent.push({ text, images });
          const result = options.result ?? { ok: true, text: '  Định luật Ohm\nU = I · R  ' };
          queueMicrotask(() => start.onEvent({ kind: 'result', inputTokens: 0, outputTokens: 0, costUsd: null, authError: false, ...result }));
        },
        abort: () => { aborted++; }
      };
    }
  };
  const gate: any = { access: async () => ({ offered: options.offered ?? true, optedIn: options.optedIn ?? true }) };
  const registry: any = { get: (id: string) => (id === 'CLAUDE_CLI' ? runtime : undefined) };
  return { service: new ServerOcrService(gate, registry), started, sent, counts: () => ({ invalidated, aborted }) };
}

const codeOf = (error: any) => error.getResponse().code;

describe('ServerOcrService', () => {
  it('reads the image with Claude haiku, no tools, and returns trimmed text', async () => {
    const { service, started, sent, counts } = harness();
    assert.deepEqual(await service.recognize(user, image), { text: 'Định luật Ohm\nU = I · R', source: 'CLAUDE_CLI' });
    assert.equal(started[0]!.model, 'haiku');
    assert.deepEqual(started[0]!.tools, []);
    assert.deepEqual(sent[0]!.images, [{ mediaType: 'image/jpeg', data: Buffer.from('jpeg-bytes').toString('base64') }]);
    assert.equal(counts().aborted, 1);
  });

  it('reads a page image buffer for the deck worker through the same gate', async () => {
    const { service, sent } = harness();
    assert.equal(await service.readImage(user, { mediaType: 'image/jpeg', data: Buffer.from('page') }), 'Định luật Ohm\nU = I · R');
    assert.deepEqual(sent[0]!.images, [{ mediaType: 'image/jpeg', data: Buffer.from('page').toString('base64') }]);
    await assert.rejects(
      harness({ optedIn: false }).service.readImage(user, { mediaType: 'image/jpeg', data: Buffer.from('page') }),
      (error: any) => codeOf(error) === 'TUTOR_NOT_ENABLED'
    );
  });

  it('refuses members the server has not opened the Claude agent to', async () => {
    await assert.rejects(harness({ offered: false }).service.recognize(user, image), (error) => codeOf(error) === 'TUTOR_NOT_OFFERED');
    await assert.rejects(harness({ optedIn: false }).service.recognize(user, image), (error) => codeOf(error) === 'TUTOR_NOT_ENABLED');
  });

  it('reports a CLI that is not ready', async () => {
    await assert.rejects(harness({ status: 'not-authenticated' }).service.recognize(user, image), (error) => codeOf(error) === 'CLAUDE_AGENT_NOT_READY');
  });

  it('rejects a missing or non-image file', async () => {
    const { service, started } = harness();
    await assert.rejects(service.recognize(user, undefined), (error) => codeOf(error) === 'OCR_IMAGE_INVALID');
    await assert.rejects(service.recognize(user, { ...image, mimetype: 'application/pdf' }), (error) => codeOf(error) === 'OCR_IMAGE_INVALID');
    assert.equal(started.length, 0);
  });

  it('fails with SERVER_OCR_FAILED and drops cached readiness on an auth error', async () => {
    const { service, counts } = harness({ result: { ok: false, text: 'Please run /login', authError: true } });
    await assert.rejects(service.recognize(user, image), (error) => codeOf(error) === 'SERVER_OCR_FAILED');
    assert.deepEqual(counts(), { invalidated: 1, aborted: 1 });
  });
});
