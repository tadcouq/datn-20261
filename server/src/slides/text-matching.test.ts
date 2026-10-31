import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { matchConfidence, rankSlides, scoreTextMatch, tokenize } from './text-matching';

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

describe('rankSlides', () => {
  const slides = [
    { id: 'net', text: 'Mạng máy tính sử dụng giao thức TCP để truyền dữ liệu.' },
    { id: 'reg', text: 'Hồi quy tuyến tính: mô hình tối thiểu hóa tổng sai số bình phương.' },
    { id: 'empty', text: '' }
  ];

  it('orders by score, drops zero scores and caps at four candidates', () => {
    const ranked = rankSlides('hồi quy tuyến tính sai số bình phương', slides, 15);
    assert.equal(ranked[0]?.slide.id, 'reg');
    assert.ok(ranked.every(({ score }) => score > 0));
    assert.ok(!ranked.some(({ slide }) => slide.id === 'empty'));
    const many = Array.from({ length: 6 }, (_, index) => ({ id: String(index), text: 'hồi quy tuyến tính' }));
    assert.equal(rankSlides('hồi quy tuyến tính sai số', many, 5).length, 4);
  });

  it('ignores OCR text shorter than the configured minimum', () => {
    assert.deepEqual(rankSlides('  hồi quy  ', slides, 15), []);
  });

  it('maps scores to confidence bands', () => {
    assert.equal(matchConfidence(0.8), 'HIGH');
    assert.equal(matchConfidence(0.5), 'MEDIUM');
    assert.equal(matchConfidence(0.1), 'LOW');
  });
});
