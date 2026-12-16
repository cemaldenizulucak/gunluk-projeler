import type { AlgorithmId } from './types';

/** Competition ranking ("1, 2, 2, 4"): ties share a place. */
export function rankRace(results: { id: AlgorithmId; steps: number }[]): Map<AlgorithmId, number> {
  const sorted = [...results].sort((a, b) => a.steps - b.steps);
  const ranks = new Map<AlgorithmId, number>();
  sorted.forEach((r, i) => {
    const prev = sorted[i - 1];
    ranks.set(r.id, prev && prev.steps === r.steps ? ranks.get(prev.id)! : i + 1);
  });
  return ranks;
}
