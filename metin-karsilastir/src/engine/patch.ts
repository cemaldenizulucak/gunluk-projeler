import { diffLines, type Hunk } from './diff';

const CONTEXT = 3;

/** A unified diff that `git apply` and `patch` accept. Empty when the texts are equal. */
export function createPatch(name: string, before: string, after: string): string {
  const a = withEndings(before);
  const b = withEndings(after);
  // Always an exact comparison: a patch that skips changes in spaces would not apply.
  const { hunks } = diffLines(a, b, { ignoreSpaces: false, ignoreCase: false });
  if (hunks.length === 0) return '';

  const file = name.replace(/[\r\n\t]/g, ' ');
  const out = [`--- ${before === '' ? '/dev/null' : `a/${file}`}\n`, `+++ ${after === '' ? '/dev/null' : `b/${file}`}\n`];
  for (const group of groupHunks(hunks)) {
    const first = group[0]!;
    const last = group.at(-1)!;
    const lead = Math.min(CONTEXT, first.a0);
    const tail = Math.min(CONTEXT, a.length - last.a1);
    const [a0, b0] = [first.a0 - lead, first.b0 - lead];
    const [a1, b1] = [last.a1 + tail, last.b1 + tail];
    out.push(`@@ -${span(a0, a1)} +${span(b0, b1)} @@\n`);
    let at = a0;
    for (const hunk of group) {
      for (; at < hunk.a0; at++) out.push(entry(' ', a[at]!));
      for (; at < hunk.a1; at++) out.push(entry('-', a[at]!));
      for (let j = hunk.b0; j < hunk.b1; j++) out.push(entry('+', b[j]!));
    }
    for (; at < a1; at++) out.push(entry(' ', a[at]!));
  }
  return out.join('');
}

const withEndings = (text: string) => text.match(/[^\n]*\n|[^\n]+$/g) ?? [];

const entry = (sign: string, line: string) =>
  line.endsWith('\n') ? sign + line : `${sign}${line}\n\\ No newline at end of file\n`;

const span = (from: number, to: number) => `${to === from ? from : from + 1}${to - from === 1 ? '' : `,${to - from}`}`;

function groupHunks(hunks: Hunk[]): Hunk[][] {
  const groups: Hunk[][] = [];
  for (const hunk of hunks) {
    const group = groups.at(-1);
    if (group && hunk.a0 - group.at(-1)!.a1 <= 2 * CONTEXT) group.push(hunk);
    else groups.push([hunk]);
  }
  return groups;
}
