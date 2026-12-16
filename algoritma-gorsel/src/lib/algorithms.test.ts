import { describe, expect, it } from 'vitest';
import { ALGORITHMS, getAlgorithm, isAlgorithmId } from './algorithms';
import { makeInput, PATTERNS, rng } from './input';
import { record } from './trace';

const sortedCopy = (a: number[]) => [...a].sort((x, y) => x - y);

describe.each(ALGORITHMS)('$name', (algo) => {
  it('sorts every input pattern and size, and the recorded steps reproduce the result', () => {
    for (const { id } of PATTERNS) {
      for (const n of [5, 6, 17, 40, 100]) {
        for (const seed of [1, 2, 3]) {
          const input = makeInput(id, n, seed);
          const work = [...input];
          [...algo.run(work)];
          expect(work).toEqual(sortedCopy(input));
          // The replayed snapshots must end in the same sorted array: proves every swap/write was reported.
          const { frames } = record(algo, input);
          expect(Array.from(frames.at(-2)!.values)).toEqual(sortedCopy(input));
        }
      }
    }
  });

  it('handles tiny and duplicate-only arrays', () => {
    for (const input of [[1], [2, 1], [1, 2], [7, 7, 7, 7], [3, 1, 3, 1]]) {
      const work = [...input];
      [...algo.run(work)];
      expect(work).toEqual(sortedCopy(input));
    }
  });

  it('marks every index as sorted by its own steps (before the final frame)', () => {
    const input = makeInput('random', 30, 9);
    const { frames } = record(algo, input);
    expect(Array.from(frames.at(-2)!.sorted).every(Boolean)).toBe(true);
  });

  it('only points at pseudocode lines that exist', () => {
    for (const step of algo.run(makeInput('random', 25, 4))) {
      expect(step.line).toBeGreaterThanOrEqual(0);
      expect(step.line).toBeLessThan(algo.code.length);
    }
  });

  it.runIf(algo.inPlace)(`stability flag matches behaviour (${algo.stable ? 'stable' : 'not stable'})`, () => {
    // Mirror every swap on records tagged with their original index, then look for equal keys out of order.
    const r = rng(11);
    let unstableSeen = false;
    for (let t = 0; t < 30 && !unstableSeen; t++) {
      const keys = Array.from({ length: 12 }, () => 1 + Math.floor(r() * 3));
      const order = keys.map((k, i) => ({ k, i }));
      for (const step of algo.run(keys.slice())) {
        if (step.kind === 'swap') [order[step.i], order[step.j]] = [order[step.j]!, order[step.i]!];
      }
      for (let i = 1; i < order.length; i++) {
        if (order[i - 1]!.k === order[i]!.k && order[i - 1]!.i > order[i]!.i) unstableSeen = true;
      }
    }
    expect(unstableSeen).toBe(!algo.stable);
  });
});

describe('operation counts', () => {
  it('bubble sort on sorted input stops after one pass (n-1 comparisons, no swaps)', () => {
    const input = Array.from({ length: 20 }, (_, i) => i + 1);
    const { totals } = record(getAlgorithm('bubble'), input);
    expect(totals).toEqual({ comparisons: 19, swaps: 0, writes: 0 });
  });

  it('selection sort always does n(n-1)/2 comparisons', () => {
    const { totals } = record(getAlgorithm('selection'), makeInput('random', 30, 5));
    expect(totals.comparisons).toBe((30 * 29) / 2);
    expect(totals.swaps).toBeLessThanOrEqual(29);
  });

  it('insertion sort swaps once per inversion', () => {
    const input = [5, 1, 4, 2, 3];
    // Inversions: (5,1) (5,4) (5,2) (5,3) (4,2) (4,3) = 6
    expect(record(getAlgorithm('insertion'), input).totals.swaps).toBe(6);
  });

  it('merge sort writes n·ceil(log2 n) values and never swaps', () => {
    const { totals } = record(getAlgorithm('merge'), makeInput('random', 32, 3));
    expect(totals.swaps).toBe(0);
    expect(totals.writes).toBe(32 * 5);
  });

  it('quick sort with a last-element pivot degrades to n(n-1)/2 comparisons on sorted input', () => {
    const n = 40;
    const sorted = Array.from({ length: n }, (_, i) => i + 1);
    const random = makeInput('random', n, 8);
    const worst = record(getAlgorithm('quick'), sorted).totals.comparisons;
    expect(worst).toBe((n * (n - 1)) / 2);
    expect(record(getAlgorithm('quick'), random).totals.comparisons).toBeLessThan(worst / 2);
  });
});

describe('isAlgorithmId', () => {
  it('accepts known ids only', () => {
    expect(isAlgorithmId('heap')).toBe(true);
    expect(isAlgorithmId('bogo')).toBe(false);
    expect(isAlgorithmId(null)).toBe(false);
  });
});
