import { contains, inSheet, parseRef, rectOf, refText, type Rect, type Ref } from './address';
import { isFormula } from './sheet';
import { tokenize } from './tokenizer';

/** What a reference becomes; null means its cell is gone (#REF!). */
interface Mapping {
  cell(ref: Ref): Ref | null;
  range(a: Ref, b: Ref): [Ref, Ref] | null;
}

/**
 * Rewrites the references in a formula and leaves everything else as typed, including spaces and
 * upper/lower case. Working on tokens instead of raw text keeps "A1" inside a string untouched.
 */
function rewrite(raw: string, map: Mapping): string {
  if (!isFormula(raw)) return raw;
  const tokens = tokenize(raw.slice(1));
  let out = '=';
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const a = t.kind === 'ref' ? parseRef(t.text) : null;
    if (!a) {
      out += t.text;
      continue;
    }
    const b =
      tokens[i + 1]?.text === ':' && tokens[i + 2]?.kind === 'ref'
        ? parseRef(tokens[i + 2].text)
        : null;
    if (b) {
      const moved = map.range(a, b);
      out += moved ? `${refText(moved[0])}:${refText(moved[1])}` : '#REF!';
      i += 2;
    } else {
      const moved = map.cell(a);
      out += moved ? refText(moved) : '#REF!';
    }
  }
  return out;
}

const valid = (ref: Ref): Ref | null => (inSheet(ref.r, ref.c) ? ref : null);

/** For copy and fill: relative parts move with the formula, `$` parts stay. */
export function shiftFormula(raw: string, dr: number, dc: number): string {
  const cell = (ref: Ref): Ref | null =>
    valid({ ...ref, r: ref.absR ? ref.r : ref.r + dr, c: ref.absC ? ref.c : ref.c + dc });
  return rewrite(raw, {
    cell,
    range: (a, b) => {
      const p = cell(a);
      const q = cell(b);
      return p && q ? [p, q] : null;
    },
  });
}

/** For cut and paste: references to the moved block follow it to its new place. */
export function followMove(raw: string, from: Rect, dr: number, dc: number): string {
  const move = (ref: Ref): Ref => ({ ...ref, r: ref.r + dr, c: ref.c + dc });
  return rewrite(raw, {
    cell: (ref) => (contains(from, ref.r, ref.c) ? valid(move(ref)) : ref),
    range: (a, b) =>
      contains(from, a.r, a.c) && contains(from, b.r, b.c) ? [move(a), move(b)] : [a, b],
  });
}

export type Axis = 'row' | 'col';

/** For inserted (count > 0) or deleted (count < 0) rows or columns, starting at `at`. */
export function adjustForLines(raw: string, axis: Axis, at: number, count: number): string {
  const get = (ref: Ref): number => (axis === 'row' ? ref.r : ref.c);
  const put = (ref: Ref, n: number): Ref => (axis === 'row' ? { ...ref, r: n } : { ...ref, c: n });
  const removedEnd = at - count; // first line after a deleted block
  const isRemoved = (n: number): boolean => count < 0 && n >= at && n < removedEnd;

  return rewrite(raw, {
    cell: (ref) => {
      const n = get(ref);
      if (isRemoved(n)) return null;
      return n >= at ? valid(put(ref, n + count)) : ref;
    },
    range: (a, b) => {
      const box = rectOf(a.r, a.c, b.r, b.c);
      const lo = axis === 'row' ? box.r1 : box.c1;
      const hi = axis === 'row' ? box.r2 : box.c2;
      // A range shrinks when part of it is deleted, and only breaks when all of it is.
      const newLo = isRemoved(lo) ? at : lo >= at ? lo + count : lo;
      const newHi = isRemoved(hi) ? at - 1 : hi >= at ? hi + count : hi;
      if (newLo > newHi) return null;
      const flipped = get(a) > get(b);
      const p = valid(put(a, flipped ? newHi : newLo));
      const q = valid(put(b, flipped ? newLo : newHi));
      return p && q ? [p, q] : null;
    },
  });
}
