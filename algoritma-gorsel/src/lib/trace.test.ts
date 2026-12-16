import { describe, expect, it } from 'vitest';
import { getAlgorithm } from './algorithms';
import { describeFrame } from './describe';
import { rankRace } from './race';
import { barState, record } from './trace';

describe('record', () => {
  const trace = record(getAlgorithm('bubble'), [3, 1, 2]);

  it('starts with the untouched input and ends fully sorted', () => {
    expect(Array.from(trace.frames[0]!.values)).toEqual([3, 1, 2]);
    expect(trace.frames[0]!.comparisons).toBe(0);
    const last = trace.frames.at(-1)!;
    expect(Array.from(last.values)).toEqual([1, 2, 3]);
    expect(Array.from(last.sorted)).toEqual([1, 1, 1]);
  });

  it('keeps independent snapshots so seeking backwards shows the old state', () => {
    const swapIdx = trace.frames.findIndex((f) => f.hl.swap);
    expect(Array.from(trace.frames[swapIdx - 1]!.values)).toEqual([3, 1, 2]);
    expect(Array.from(trace.frames[swapIdx]!.values)).toEqual([1, 3, 2]);
  });

  it('counters are cumulative and match the totals', () => {
    const last = trace.frames.at(-1)!;
    expect(last.comparisons).toBe(trace.totals.comparisons);
    expect(last.swaps).toBe(trace.totals.swaps);
    for (let i = 1; i < trace.frames.length; i++) expect(trace.frames[i]!.comparisons).toBeGreaterThanOrEqual(trace.frames[i - 1]!.comparisons);
  });

  it('carries the active range and pivot for quick sort', () => {
    const q = record(getAlgorithm('quick'), [4, 2, 5, 1, 3]);
    const f = q.frames.find((fr) => fr.hl.compare)!;
    expect(f.hl.range).toEqual([0, 4]);
    expect(f.hl.pivot).toBe(4);
  });
});

describe('barState', () => {
  const trace = record(getAlgorithm('quick'), [4, 2, 5, 1, 3]);
  it('colours compared bars and dims bars outside the range', () => {
    const f = trace.frames.find((fr) => fr.hl.compare && fr.hl.range && fr.hl.range[0] > 0)!;
    expect(barState(f, f.hl.compare![0])).toBe('compare');
    expect(barState(f, 0)).toMatch(/sorted|dim/);
  });
  it('everything is sorted in the final frame', () => {
    const last = trace.frames.at(-1)!;
    expect([0, 1, 2, 3, 4].map((i) => barState(last, i))).toEqual(Array(5).fill('sorted'));
  });
});

describe('describeFrame', () => {
  const trace = record(getAlgorithm('bubble'), [2, 1]);
  it('explains each kind of step', () => {
    const last = trace.frames.length - 1;
    expect(describeFrame(trace.frames[0]!, 0, last)).toMatch(/Ready/);
    expect(describeFrame(trace.frames[1]!, 1, last)).toBe('Compare 2 with 1');
    expect(describeFrame(trace.frames[2]!, 2, last)).toMatch(/^Swap 2 and 1/);
    expect(describeFrame(trace.frames[last]!, last, last)).toBe('Sorted!');
  });
});

describe('rankRace', () => {
  it('uses competition ranking with shared places', () => {
    const r = rankRace([
      { id: 'bubble', steps: 90 },
      { id: 'merge', steps: 30 },
      { id: 'quick', steps: 30 },
      { id: 'heap', steps: 50 },
    ]);
    expect(Object.fromEntries(r)).toEqual({ merge: 1, quick: 1, heap: 3, bubble: 4 });
  });
});
