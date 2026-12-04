import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cardAiChoices, serverOcrAvailable } from './ai-choices';

const config = (source: 'USER' | 'SYSTEM' | 'NONE', provider: string | null, systemAvailable: boolean) => ({ source, provider, systemAvailable });

describe('cardAiChoices', () => {
  it('offers the iPhone, the server AI and a key when all exist', () => {
    assert.deepEqual(cardAiChoices({ config: config('SYSTEM', 'ANTHROPIC', true), deviceAvailable: true }), { options: ['device', 'server', 'key'], selected: 'server' });
  });

  it('keeps offering the server AI to a learner who stored a key', () => {
    assert.deepEqual(cardAiChoices({ config: config('USER', 'OPENAI', true), deviceAvailable: false }), { options: ['server', 'key'], selected: 'key' });
  });

  it('treats both Apple runtimes as the iPhone choice and keeps it visible when stored', () => {
    assert.deepEqual(cardAiChoices({ config: config('USER', 'APPLE_PCC', false), deviceAvailable: false }), { options: ['device', 'key'], selected: 'device' });
  });

  it('selects nothing before any AI is set', () => {
    assert.deepEqual(cardAiChoices({ config: config('NONE', null, false), deviceAvailable: true }), { options: ['device', 'key'], selected: null });
    assert.deepEqual(cardAiChoices({ config: null, deviceAvailable: false }), { options: ['key'], selected: null });
  });
});

describe('serverOcrAvailable', () => {
  it('needs the server to offer a ready Claude agent', () => {
    assert.equal(serverOcrAvailable({ claudeAgent: { status: 'ready' } }), true);
    assert.equal(serverOcrAvailable({ claudeAgent: { status: 'not-authenticated' } }), false);
    assert.equal(serverOcrAvailable({}), false);
    assert.equal(serverOcrAvailable(null), false);
  });
});
