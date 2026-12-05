import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { evaluateMatchSet } from './match-eval';

describe('evaluateMatchSet', () => {
  it('counts top-1 and top-3 hits and reports a miss with a null rank', () => {
    const result = evaluateMatchSet({
      slides: [
        { id: 'reg', text: 'Hồi quy tuyến tính tối thiểu hóa tổng sai số bình phương.' },
        { id: 'net', text: 'Mạng máy tính dùng giao thức TCP để truyền dữ liệu tin cậy.' }
      ],
      cases: [
        { name: 'hit', ocr: 'hồi quy tuyến tính sai số bình phương', expected: 'reg' },
        // No shared word even after folding diacritics ("cây" would fold onto "tin cậy").
        { name: 'miss', ocr: 'phân cụm k-means chọn tâm cụm ngẫu nhiên', expected: 'net' }
      ]
    });
    assert.equal(result.total, 2);
    assert.equal(result.top1, 1);
    assert.equal(result.top3, 1);
    assert.equal(result.rows[0]!.rank, 1);
    assert.equal(result.rows[1]!.rank, null);
  });
});
