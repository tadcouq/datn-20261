import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { estimateCostUsd } from './pricing';

const usage = (u: Partial<Parameters<typeof estimateCostUsd>[1]>) => ({
  inputTokens: 0, cacheWrite5mTokens: 0, cacheWrite1hTokens: 0, cacheReadTokens: 0, outputTokens: 0, ...u
});

describe('estimateCostUsd', () => {
  it('matches the CLI’s own total_cost_usd for a real Haiku turn', () => {
    // claude 2.1.311, claude-haiku-5-5: in 2, 1h cache write 801, out 20 → total_cost_usd 0.0001704
    const cost = estimateCostUsd('haiku', usage({ inputTokens: 2, cacheWrite1hTokens: 801, outputTokens: 20 }));
    assert.ok(cost !== null && Math.abs(cost - 0.0001704) < 1e-10, String(cost));
  });

  it('prices Sonnet and Opus by alias or full model id', () => {
    const million = usage({ inputTokens: 1_000_000, outputTokens: 1_000_000 });
    assert.equal(estimateCostUsd('sonnet', million), 12);
    assert.equal(estimateCostUsd('claude-sonnet-5-5', million), 12);
    assert.equal(estimateCostUsd('opus', million), 24);
    assert.equal(estimateCostUsd('sonnet', usage({ cacheReadTokens: 1_000_000, cacheWrite5mTokens: 1_000_000 })), 0.2 + 2.5);
  });

  it('declines to guess for an unknown model', () => {
    assert.equal(estimateCostUsd('mystery-model', usage({ inputTokens: 10 })), null);
  });
});
