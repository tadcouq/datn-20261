import assert from 'node:assert/strict';
import { it } from 'node:test';
import { readCaptureText } from './capture-ocr';

const vision = async () => ({ text: 'vision', confidence: 0.9, source: 'APPLE_VISION' as const });

it('uses Apple Vision when the setting says so', async () => {
  let serverCalls = 0;
  const result = await readCaptureText('APPLE_VISION', { server: async () => { serverCalls++; return { text: 'x' }; }, vision });
  assert.deepEqual(result, { ocr: { text: 'vision', confidence: 0.9, source: 'APPLE_VISION' }, serverFailed: false });
  assert.equal(serverCalls, 0);
});

it('uses the server text with source CLAUDE_CLI, or NONE when it read nothing', async () => {
  assert.deepEqual(await readCaptureText('CLAUDE_CLI', { server: async () => ({ text: ' U = I · R ' }), vision }), {
    ocr: { text: 'U = I · R', confidence: null, source: 'CLAUDE_CLI' }, serverFailed: false
  });
  assert.deepEqual((await readCaptureText('CLAUDE_CLI', { server: async () => ({ text: '  ' }), vision })).ocr, { text: '', confidence: null, source: 'NONE' });
});

it('falls back to Apple Vision when the server cannot read the photo', async () => {
  const result = await readCaptureText('CLAUDE_CLI', { server: async () => { throw new Error('offline'); }, vision });
  assert.deepEqual(result, { ocr: { text: 'vision', confidence: 0.9, source: 'APPLE_VISION' }, serverFailed: true });
});
