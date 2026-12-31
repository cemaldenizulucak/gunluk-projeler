export interface Edit {
  from: number;
  to: number;
  text: string;
}

const isHigh = (code: number) => code >= 0xd800 && code <= 0xdbff;
const isLow = (code: number) => code >= 0xdc00 && code <= 0xdfff;

/**
 * What changed in a text field. A browser only tells us the new text and the caret. Everything
 * after the caret was not touched, which settles cases that a plain comparison cannot:
 * typing "a" inside "aaa", or replacing "Friday" by "Saturday" (whole word, not just "Fri").
 */
export function findEdit(old: string, next: string, caret: number): Edit | null {
  if (old === next) return null;
  let tail = next.length - caret;
  if (tail < 0 || tail > old.length || old.slice(old.length - tail) !== next.slice(caret)) {
    tail = 0;
    const most = Math.min(old.length, next.length);
    while (tail < most && old[old.length - 1 - tail] === next[next.length - 1 - tail]) tail++;
  }
  // Never cut an emoji in half.
  if (tail > 0 && isLow(next.charCodeAt(next.length - tail))) tail--;
  const most = Math.min(old.length, next.length) - tail;
  let head = 0;
  while (head < most && old[head] === next[head]) head++;
  if (head > 0 && isHigh(old.charCodeAt(head - 1))) head--;
  return { from: head, to: old.length - tail, text: next.slice(head, next.length - tail) };
}
