import assert from 'node:assert/strict';
import { it } from 'node:test';
import { persistCapture } from './capture-storage.web';

it('web capture rejects remote URLs and non-image blobs before persistence', async () => {
  await assert.rejects(persistCapture('https://example.com/image.jpg', 'id'), /Invalid capture/);
  await assert.rejects(persistCapture('data:image/svg+xml,<svg/>', 'id'), /Unsupported capture/);
  const uri = URL.createObjectURL(new Blob(['text'], { type: 'text/plain' }));
  try { await assert.rejects(persistCapture(uri, 'id'), /Unsupported capture/); }
  finally { URL.revokeObjectURL(uri); }
});

it('web capture converts an ephemeral blob URL into durable image data', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'FileReader');
  class Reader {
    result = '';
    onload?: () => void;
    readAsDataURL(blob: Blob) {
      void blob.arrayBuffer().then((bytes) => {
        this.result = `data:${blob.type};base64,${Buffer.from(bytes).toString('base64')}`;
        this.onload?.();
      });
    }
  }
  Object.defineProperty(globalThis, 'FileReader', { configurable: true, value: Reader });
  const uri = URL.createObjectURL(new Blob(['jpeg-bytes'], { type: 'image/jpeg' }));
  try {
    const saved = await persistCapture(uri, 'id');
    URL.revokeObjectURL(uri);
    assert.equal(await (await fetch(saved)).text(), 'jpeg-bytes');
    assert.ok(saved.startsWith('data:image/jpeg;capture=id;base64,'));
    const copied = await persistCapture(saved, 'copy');
    assert.ok(copied.startsWith('data:image/jpeg;capture=copy;base64,'));
    assert.equal(await (await fetch(copied)).text(), 'jpeg-bytes');
    const other = await persistCapture('data:image/jpeg;base64,anBlZy1ieXRlcw==', 'another');
    assert.notEqual(saved, other);
    assert.equal(await (await fetch(other)).text(), 'jpeg-bytes');
  } finally {
    URL.revokeObjectURL(uri);
    if (original) Object.defineProperty(globalThis, 'FileReader', original);
    else Reflect.deleteProperty(globalThis, 'FileReader');
  }
});
