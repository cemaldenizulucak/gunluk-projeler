/** One primitive operation emitted by a sorting algorithm. `line` points at the pseudocode line being executed. */
export type Step =
  | { kind: 'compare'; i: number; j: number; line: number }
  | { kind: 'swap'; i: number; j: number; line: number }
  | { kind: 'write'; i: number; value: number; line: number }
  | { kind: 'pivot'; i: number; line: number }
  | { kind: 'range'; lo: number; hi: number; line: number }
  | { kind: 'sorted'; indices: number[]; line: number };

export type AlgorithmId = 'bubble' | 'selection' | 'insertion' | 'merge' | 'quick' | 'heap';

export interface AlgorithmInfo {
  id: AlgorithmId;
  name: string;
  /** Short plain-English description. */
  summary: string;
  best: string;
  average: string;
  worst: string;
  space: string;
  stable: boolean;
  inPlace: boolean;
  code: string[];
  /** Sorts `a` in place, yielding every compare / swap / write it performs. */
  run: (a: number[]) => Generator<Step, void, void>;
}

export interface Counters {
  comparisons: number;
  swaps: number;
  writes: number;
}

export interface Highlight {
  compare?: [number, number];
  swap?: [number, number];
  write?: number;
  pivot?: number;
  range?: [number, number];
}

/** A full snapshot of the array after one step, so playback can seek forwards and backwards instantly. */
export interface Frame extends Counters {
  values: Uint16Array;
  sorted: Uint8Array;
  hl: Highlight;
  line: number;
}
