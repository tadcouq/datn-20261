import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { detectDeckFile } from './deck-file';

describe('detectDeckFile', () => {
  it('detects PDF from its magic bytes', () => {
    assert.deepEqual(detectDeckFile(Buffer.from('%PDF-1.7\n')), {
      mimeType: 'application/pdf',
      extension: 'pdf'
    });
  });

  it('detects PPTX from ZIP and Office package markers', () => {
    const pptx = Buffer.concat([
      Buffer.from([0x50, 0x4b, 0x03, 0x04]),
      Buffer.from('random/[Content_Types].xml/random/ppt/slides/slide1.xml')
    ]);
    assert.deepEqual(detectDeckFile(pptx), {
      mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      extension: 'pptx'
    });
  });

  it('rejects a generic ZIP and arbitrary bytes', () => {
    assert.equal(detectDeckFile(Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00])), null);
    assert.equal(detectDeckFile(Buffer.from('not a document')), null);
  });
});
