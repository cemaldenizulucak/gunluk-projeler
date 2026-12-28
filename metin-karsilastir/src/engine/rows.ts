import type { Hunk } from './diff';

export type Layout = 'split' | 'unified';

/** One row on screen. Line numbers count from 0 and -1 means "nothing on this side". */
export type Row =
  | { type: 'head'; hunk: number }
  | { type: 'fold'; a: number; b: number; count: number }
  | { type: 'same'; a: number; b: number }
  /** `pair` is the other version of the line, used for the word marks. */
  | { type: 'split'; hunk: number; a: number; b: number; paired: boolean }
  | { type: 'old' | 'new'; hunk: number; line: number; pair: number };

export const CONTEXT = 3;
/** Folding fewer lines than this would save no space. */
const MIN_FOLD = 4;

export interface RowOptions {
  layout: Layout;
  fold: boolean;
  /** First old line of every fold that was opened. */
  opened: ReadonlySet<number>;
}

export function buildRows(hunks: Hunk[], lengthA: number, { layout, fold, opened }: RowOptions): Row[] {
  const rows: Row[] = [];
  let a = 0;
  let b = 0;

  const same = (count: number, first: boolean, last: boolean) => {
    const before = first ? 0 : CONTEXT;
    const after = last ? 0 : CONTEXT;
    const hidden = count - before - after;
    const folds = fold && hidden >= MIN_FOLD && !opened.has(a + before);
    for (let k = 0; k < count; k++) {
      if (folds && k === before) {
        rows.push({ type: 'fold', a: a + k, b: b + k, count: hidden });
        k += hidden - 1;
      } else rows.push({ type: 'same', a: a + k, b: b + k });
    }
    a += count;
    b += count;
  };

  hunks.forEach((hunk, h) => {
    same(hunk.a0 - a, h === 0, false);
    rows.push({ type: 'head', hunk: h });
    if (layout === 'split') splitRows(rows, hunk, h);
    else unifiedRows(rows, hunk, h);
    a = hunk.a1;
    b = hunk.b1;
  });
  same(lengthA - a, hunks.length === 0, true);
  return rows;
}

function splitRows(rows: Row[], hunk: Hunk, h: number) {
  let a = hunk.a0;
  let b = hunk.b0;
  const fill = (endA: number, endB: number) => {
    while (a < endA || b < endB) {
      rows.push({ type: 'split', hunk: h, a: a < endA ? a++ : -1, b: b < endB ? b++ : -1, paired: false });
    }
  };
  for (const [pairA, pairB] of hunk.pairs) {
    fill(pairA, pairB);
    rows.push({ type: 'split', hunk: h, a: a++, b: b++, paired: true });
  }
  fill(hunk.a1, hunk.b1);
}

function unifiedRows(rows: Row[], hunk: Hunk, h: number) {
  const toNew = new Map(hunk.pairs);
  const toOld = new Map(hunk.pairs.map(([a, b]) => [b, a]));
  for (let a = hunk.a0; a < hunk.a1; a++) rows.push({ type: 'old', hunk: h, line: a, pair: toNew.get(a) ?? -1 });
  for (let b = hunk.b0; b < hunk.b1; b++) rows.push({ type: 'new', hunk: h, line: b, pair: toOld.get(b) ?? -1 });
}
