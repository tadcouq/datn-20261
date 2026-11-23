import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { matchConfidence, rankSlides } from '../slides/text-matching';

/** One measurement set: the slides of a week and real OCR texts with the slide each should match. */
export interface MatchEvalSet {
  slides: Array<{ id: string; text: string }>;
  cases: Array<{ name: string; ocr: string; expected: string }>;
}

export interface MatchEvalResult {
  total: number;
  top1: number;
  top3: number;
  rows: Array<{ name: string; expected: string; rank: number | null; best: string | null; score: number | null; confidence: string }>;
}

export function evaluateMatchSet(set: MatchEvalSet, minCharacters = 15): MatchEvalResult {
  const rows = set.cases.map((testCase) => {
    const ranked = rankSlides(testCase.ocr, set.slides, minCharacters);
    const position = ranked.findIndex(({ slide }) => slide.id === testCase.expected);
    const bestScore = ranked[0]?.score ?? null;
    return {
      name: testCase.name,
      expected: testCase.expected,
      rank: position === -1 ? null : position + 1,
      best: ranked[0]?.slide.id ?? null,
      score: bestScore === null ? null : Math.round(bestScore * 1000) / 1000,
      confidence: matchConfidence(bestScore ?? 0)
    };
  });
  return {
    total: rows.length,
    top1: rows.filter((row) => row.rank === 1).length,
    top3: rows.filter((row) => row.rank !== null && row.rank <= 3).length,
    rows
  };
}

// Usage: tsx src/scripts/match-eval.ts [folder of *.json sets] (default test/fixtures/match-eval)
if (require.main === module) {
  const folder = resolve(process.argv[2] ?? join(__dirname, '../../test/fixtures/match-eval'));
  const minCharacters = Number(process.env.MATCH_MIN_OCR_CHARACTERS ?? 15);
  let total = 0;
  let top1 = 0;
  let top3 = 0;
  for (const file of readdirSync(folder).filter((name) => name.endsWith('.json')).sort()) {
    const result = evaluateMatchSet(JSON.parse(readFileSync(join(folder, file), 'utf8')) as MatchEvalSet, minCharacters);
    console.log(`\n# ${file}`);
    console.table(result.rows);
    total += result.total;
    top1 += result.top1;
    top3 += result.top3;
  }
  const percent = (value: number) => (total ? `${Math.round((value / total) * 100)}%` : '-');
  console.log(`\nTổng ${total} ca · top-1 ${top1} (${percent(top1)}) · top-3 ${top3} (${percent(top3)})`);
}
