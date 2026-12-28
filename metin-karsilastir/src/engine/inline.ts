import { comparable, type Options } from './diff';
import { myers } from './myers';
import { intern, isSpace, tokenize } from './tokens';

export interface Segment {
  text: string;
  changed: boolean;
}

/** Longer lines are shown without word marks. Nobody reads a minified file word by word. */
const MAX_LENGTH = 5000;

/** Marks the words that differ between two versions of a line, or returns null if hardly anything is left in common. */
export function diffWords(a: string, b: string, options: Options): [Segment[], Segment[]] | null {
  if (a.length > MAX_LENGTH || b.length > MAX_LENGTH) return null;
  const left = tokenize(a);
  const right = tokenize(b);
  const key = (token: string) => (options.ignoreSpaces && isSpace(token) ? ' ' : comparable(token, options));
  const [idsA, idsB] = intern(left.map(key), right.map(key)) as [Int32Array, Int32Array];
  const marks = myers(idsA, idsB);

  const kept = left.reduce((sum, token, i) => sum + (marks.a[i] || isSpace(token) ? 0 : token.length), 0);
  const longest = Math.max(a.replace(/\s/g, '').length, b.replace(/\s/g, '').length);
  if (longest > 0 && kept / longest < 0.25) return null;
  return [segments(left, marks.a, options), segments(right, marks.b, options)];
}

function segments(tokens: string[], marks: Uint8Array, { ignoreSpaces }: Options): Segment[] {
  const out: Segment[] = [];
  tokens.forEach((text, i) => {
    let changed = marks[i] === 1;
    if (isSpace(text)) {
      const between = marks[i - 1] === 1 && marks[i + 1] === 1;
      // A space between two changed words joins them into one mark.
      changed = between || (changed && !ignoreSpaces);
    }
    const last = out.at(-1);
    if (last?.changed === changed) last.text += text;
    else out.push({ text, changed });
  });
  return out;
}
