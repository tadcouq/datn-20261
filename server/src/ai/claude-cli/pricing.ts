export interface TokenUsage {
  inputTokens: number;
  cacheWrite5mTokens: number;
  cacheWrite1hTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
}

/** USD per million tokens: [input, output, cache read]. Cache writes cost 1.25× input (5 min) or 2× input (1 h). */
const RATES: [RegExp, [number, number, number]][] = [
  [/opus/i, [4, 20, 0.2]],
  [/sonnet/i, [2, 10, 0.2]],
  // Haiku 5.5 prompts over 100K tokens cost more; a tutor turn stays well under that.
  [/haiku/i, [0.1, 0.5, 0.01]]
];

/**
 * List-price estimate for usage the CLI has not priced yet (a turn cut off before its `result`).
 * The CLI's own `total_cost_usd` stays the source of truth whenever it arrives.
 */
export function estimateCostUsd(model: string, usage: TokenUsage): number | null {
  const rates = RATES.find(([pattern]) => pattern.test(model))?.[1];
  if (!rates) return null;
  const [input, output, cacheRead] = rates;
  return (
    usage.inputTokens * input
    + usage.cacheWrite5mTokens * input * 1.25
    + usage.cacheWrite1hTokens * input * 2
    + usage.cacheReadTokens * cacheRead
    + usage.outputTokens * output
  ) / 1_000_000;
}
