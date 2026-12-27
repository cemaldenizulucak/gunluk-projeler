import type { LinkType } from './plan';

export interface Box {
  left: number;
  right: number;
  /** Vertical middle */
  y: number;
}

const GAP = 9;

/**
 * An arrow made of horizontal and vertical lines from one bar to another.
 * `half` is half the height of a bar, `row` the height of a row.
 */
export function route(type: LinkType, from: Box, to: Box, half: number, row: number): string {
  const down = to.y > from.y ? 1 : -1;
  const fromFinish = type === 'FS' || type === 'FF';
  const toStart = type === 'FS' || type === 'SS';

  if (type === 'FS') {
    // The usual case: go right, then drop onto the start of the next bar.
    const x = to.left + Math.min(GAP, (to.right - to.left) / 2);
    if (x >= from.right) return `M${from.right} ${from.y}H${x}V${to.y - down * half}`;
  }

  const x1 = fromFinish ? from.right : from.left;
  const x2 = toStart ? to.left : to.right;
  const out = x1 + (fromFinish ? GAP : -GAP);
  const into = x2 + (toStart ? -GAP : GAP);
  if (fromFinish !== toStart) {
    // Same side on both bars: one detour around whichever sticks out further.
    const x = fromFinish ? Math.max(out, into) : Math.min(out, into);
    return `M${x1} ${from.y}H${x}V${to.y}H${x2}`;
  }
  // Opposite sides that overlap: change over in the gap between the rows.
  return `M${x1} ${from.y}H${out}V${from.y + (down * row) / 2}H${into}V${to.y}H${x2}`;
}
