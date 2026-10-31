import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { scoreTextMatch, tokenize } from './text-matching';

describe('slide text matching', () => {
  it('normalizes punctuation while retaining Vietnamese words', () => {
    assert.deepEqual(tokenize('Học máy: phân loại, hồi quy!'), [
      'học', 'máy', 'phân', 'loại', 'hồi', 'quy'
    ]);
  });

  it('ranks a partial capture above an unrelated slide', () => {
    const capture = 'mô hình hồi quy tuyến tính tối thiểu hóa sai số bình phương';
    const correct = 'Hồi quy tuyến tính: mô hình tối thiểu hóa tổng sai số bình phương.';
    const unrelated = 'Mạng máy tính sử dụng giao thức TCP để truyền dữ liệu.';
    assert.ok(scoreTextMatch(capture, correct) > 0.65);
    assert.ok(scoreTextMatch(capture, correct) > scoreTextMatch(capture, unrelated));
  });

  it('returns zero for empty OCR text', () => {
    assert.equal(scoreTextMatch('', 'Nội dung slide'), 0);
  });
});
