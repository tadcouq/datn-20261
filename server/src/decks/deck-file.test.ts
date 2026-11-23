import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { deckFileName, detectDeckFile } from './deck-file';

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

describe('deckFileName', () => {
  it('decodes the percent-encoded filename expo/fetch sends', () => {
    assert.equal(deckFileName('%C4%90%E1%BB%81%20b%C3%A0i%201.pdf'), 'Đề bài 1.pdf');
  });

  it('keeps plain names and names that only look encoded, and caps the length', () => {
    assert.equal(deckFileName('lecture.pdf'), 'lecture.pdf');
    assert.equal(deckFileName('giảm 50%.pdf'), 'giảm 50%.pdf');
    assert.equal(deckFileName('100%zz.pdf'), '100%zz.pdf');
    assert.equal(deckFileName('bad %E0%A4%A.pdf'), 'bad %E0%A4%A.pdf');
    assert.equal(deckFileName('a'.repeat(300)).length, 255);
  });
});
