import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { afterAnswer, type SessionItem } from './review-session';

const card = (id: string): SessionItem => ({ kind: 'card', id });

describe('afterAnswer', () => {
  it('drops the answered item', () => {
    assert.deepEqual(afterAnswer([card('a'), card('b')], 'remembered').map((item) => item.id), ['b']);
    assert.deepEqual(afterAnswer([card('a'), card('b')], 'blurred').map((item) => item.id), ['b']);
  });

  it('brings a forgotten card back once, at the end, as practice', () => {
    const queue = afterAnswer([card('a'), card('b')], 'forgot');
    assert.deepEqual(queue, [card('b'), { kind: 'card', id: 'a:practice', practice: true }]);
    const later = afterAnswer(afterAnswer(queue, 'remembered'), 'forgot');
    assert.deepEqual(later, []);
  });

  it('does not bring Photo v1 items back', () => {
    assert.deepEqual(afterAnswer([{ kind: 'photo', id: 'p' }], 'forgot'), []);
  });

  it('leaves an empty queue alone', () => {
    assert.deepEqual(afterAnswer([], 'forgot'), []);
  });
});
