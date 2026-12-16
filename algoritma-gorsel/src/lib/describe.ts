import type { Frame } from './types';

/** Human-readable caption for the current frame (shown under the bars and announced to screen readers). */
export function describeFrame(frame: Frame, index: number, last: number): string {
  const v = frame.values;
  const { hl } = frame;
  if (index === 0) return 'Ready. Press Play or step through with the arrow keys.';
  if (index >= last) return 'Sorted!';
  if (hl.swap) return `Swap ${v[hl.swap[1]]} and ${v[hl.swap[0]]} (positions ${hl.swap[0]} and ${hl.swap[1]})`;
  if (hl.write !== undefined) return `Write ${v[hl.write]} to position ${hl.write}`;
  if (hl.compare) return `Compare ${v[hl.compare[0]]} with ${v[hl.compare[1]]}`;
  if (hl.pivot !== undefined) return `Pivot / current pick: ${v[hl.pivot]} at position ${hl.pivot}`;
  if (hl.range) return `Working on positions ${hl.range[0]}–${hl.range[1]}`;
  return 'Marking items as in place';
}

export function formatNumber(n: number): string {
  return n.toLocaleString('en-US');
}
