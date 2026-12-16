import type { AlgorithmInfo, Counters, Frame, Highlight, Step } from './types';

export interface Trace {
  frames: Frame[];
  totals: Counters;
}

/** Safety net so a buggy algorithm can never freeze the tab. 100 reversed items with bubble sort need ~10k steps. */
export const MAX_STEPS = 50_000;

/**
 * Runs the algorithm's generator on a private copy of `input` and replays every step on a second copy,
 * storing one snapshot per step. Playback then only has to pick `frames[index]`, which makes
 * stepping backwards and scrubbing as cheap as stepping forwards.
 */
export function record(algo: AlgorithmInfo, input: readonly number[]): Trace {
  const work = [...input];
  const values = Uint16Array.from(input);
  const sorted = new Uint8Array(input.length);
  const totals: Counters = { comparisons: 0, swaps: 0, writes: 0 };
  let range: [number, number] | undefined;
  let pivot: number | undefined;

  const snap = (hl: Highlight, line: number): Frame => ({
    values: values.slice(),
    sorted: sorted.slice(),
    hl: { ...hl, range, pivot },
    line,
    ...totals,
  });

  const frames: Frame[] = [snap({}, -1)];
  for (const step of algo.run(work)) {
    frames.push(snap(apply(step), step.line));
    if (frames.length > MAX_STEPS) throw new Error(`${algo.name} exceeded ${MAX_STEPS} steps`);
  }
  // Final frame: everything green, no highlights.
  sorted.fill(1);
  range = undefined;
  pivot = undefined;
  frames.push(snap({}, -1));
  return { frames, totals: { ...totals } };

  function apply(step: Step): Highlight {
    switch (step.kind) {
      case 'compare':
        totals.comparisons++;
        return { compare: [step.i, step.j] };
      case 'swap': {
        totals.swaps++;
        const t = values[step.i]!;
        values[step.i] = values[step.j]!;
        values[step.j] = t;
        return { swap: [step.i, step.j] };
      }
      case 'write':
        totals.writes++;
        values[step.i] = step.value;
        return { write: step.i };
      case 'pivot':
        pivot = step.i;
        return {};
      case 'range':
        range = [step.lo, step.hi];
        pivot = undefined;
        return {};
      case 'sorted':
        for (const i of step.indices) sorted[i] = 1;
        return {};
    }
  }
}

export type BarState = 'idle' | 'compare' | 'swap' | 'write' | 'pivot' | 'sorted' | 'dim';

/** What colour a bar should have in a frame. Active operations win over "sorted", which wins over "pivot". */
export function barState(frame: Frame, i: number): BarState {
  const { hl } = frame;
  if (hl.swap && (hl.swap[0] === i || hl.swap[1] === i)) return 'swap';
  if (hl.write === i) return 'write';
  if (hl.compare && (hl.compare[0] === i || hl.compare[1] === i)) return 'compare';
  if (frame.sorted[i]) return 'sorted';
  if (hl.pivot === i) return 'pivot';
  if (hl.range && (i < hl.range[0] || i > hl.range[1])) return 'dim';
  return 'idle';
}
