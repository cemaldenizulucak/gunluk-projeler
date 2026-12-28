/**
 * Myers' O(ND) difference algorithm in its linear-space form.
 *
 * It works on two sequences of integers, where equal numbers mean equal
 * elements, and marks the elements that are not part of the common sequence.
 * Lines and words are both turned into integers first, so the same code
 * compares whole files and single lines.
 */
export interface Marks {
  /** 1 where an element of `a` was removed. */
  a: Uint8Array;
  /** 1 where an element of `b` was added. */
  b: Uint8Array;
  /** False when the search was cut short, so a smaller difference may exist. */
  minimal: boolean;
}

/** Edits searched from each end before a split is forced. Cost grows with its square. */
export const DEFAULT_LIMIT = 2000;

export function myers(a: Int32Array, b: Int32Array, limit = DEFAULT_LIMIT): Marks {
  const marks: Marks = { a: new Uint8Array(a.length), b: new Uint8Array(b.length), minimal: true };

  // An element that exists on one side only can never match. Taking those out
  // first keeps the result exact and makes unrelated texts cheap to compare.
  const keptA = keepShared(a, b, marks.a);
  const keptB = keepShared(b, a, marks.b);
  const x = keptA.map((i) => a[i]!);
  const y = keptB.map((i) => b[i]!);

  const size = 2 * Math.min(limit + 1, x.length + y.length + 1) + 3;
  const forward = new Int32Array(size);
  const backward = new Int32Array(size);

  // Explicit stack: recursion depth would depend on the input.
  const stack: [number, number, number, number][] = [[0, x.length, 0, y.length]];
  while (stack.length > 0) {
    let [aLo, aHi, bLo, bHi] = stack.pop()!;
    while (aLo < aHi && bLo < bHi && x[aLo] === y[bLo]) { aLo++; bLo++; }
    while (aLo < aHi && bLo < bHi && x[aHi - 1] === y[bHi - 1]) { aHi--; bHi--; }
    if (aLo === aHi || bLo === bHi) {
      for (let i = aLo; i < aHi; i++) marks.a[keptA[i]!] = 1;
      for (let j = bLo; j < bHi; j++) marks.b[keptB[j]!] = 1;
      continue;
    }
    const split = middle(x, aLo, aHi, y, bLo, bHi, forward, backward, limit);
    if (!split.exact) marks.minimal = false;
    stack.push([split.x, aHi, split.y, bHi], [aLo, split.x, bLo, split.y]);
  }
  return marks;
}

function keepShared(own: Int32Array, other: Int32Array, marks: Uint8Array): Int32Array {
  const known = new Set(other);
  const kept = new Int32Array(own.length);
  let n = 0;
  for (let i = 0; i < own.length; i++) {
    if (known.has(own[i]!)) kept[n++] = i;
    else marks[i] = 1;
  }
  return kept.subarray(0, n);
}

/**
 * Finds a point on a shortest edit path by searching from both corners until
 * the two searches meet. The ranges are not empty and share no first or last
 * element, so both halves are smaller than the input.
 */
function middle(
  a: Int32Array, aLo: number, aHi: number,
  b: Int32Array, bLo: number, bHi: number,
  forward: Int32Array, backward: Int32Array, limit: number,
): { x: number; y: number; exact: boolean } {
  const n = aHi - aLo;
  const m = bHi - bLo;
  const delta = n - m;
  const odd = (delta & 1) !== 0;
  const max = Math.min(Math.ceil((n + m) / 2), limit);
  const zero = max + 1;
  forward[zero + 1] = 0;
  backward[zero + 1] = 0;

  for (let d = 0; d <= max; d++) {
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && forward[zero + k - 1]! < forward[zero + k + 1]!)
        ? forward[zero + k + 1]! : forward[zero + k - 1]! + 1;
      let y = x - k;
      while (x < n && y < m && x >= 0 && y >= 0 && a[aLo + x] === b[bLo + y]) { x++; y++; }
      forward[zero + k] = x;
      const r = delta - k;
      if (odd && r > -d && r < d && x + backward[zero + r]! >= n) return { x: aLo + x, y: bLo + y, exact: true };
    }
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && backward[zero + k - 1]! < backward[zero + k + 1]!)
        ? backward[zero + k + 1]! : backward[zero + k - 1]! + 1;
      let y = x - k;
      while (x < n && y < m && x >= 0 && y >= 0 && a[aHi - 1 - x] === b[bHi - 1 - y]) { x++; y++; }
      backward[zero + k] = x;
      const r = delta - k;
      if (!odd && r >= -d && r <= d && x + forward[zero + r]! >= n) return { x: aHi - x, y: bHi - y, exact: true };
    }
  }

  // Too different to finish: split where the forward search got furthest.
  let best = { x: 0, y: 0 };
  for (let k = -max; k <= max; k += 2) {
    const x = Math.min(forward[zero + k]!, n);
    const y = x - k;
    if (y >= 0 && y <= m && x + y > best.x + best.y) best = { x, y };
  }
  return { x: aLo + best.x, y: bLo + best.y, exact: false };
}
