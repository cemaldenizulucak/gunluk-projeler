import type { Hunk, Move } from './diff';

export type Choice = 'old' | 'new' | 'both';

/** Choices are stored by position, so they survive a change of options that leaves the hunk as it is. */
export type Choices = Readonly<Record<string, Choice>>;

export const hunkKey = (h: Hunk) => `${h.a0}-${h.a1}:${h.b0}-${h.b1}`;

/** Until something is chosen, the new version counts. */
export const choiceFor = (choices: Choices, hunk: Hunk): Choice => choices[hunkKey(hunk)] ?? 'new';

export function mergeLines(a: string[], b: string[], hunks: Hunk[], choices: Choices): string[] {
  const out: string[] = [];
  const take = (lines: string[], from: number, to: number) => {
    for (let i = from; i < to; i++) out.push(lines[i]!);
  };
  let at = 0;
  for (const hunk of hunks) {
    take(b, at, hunk.b0);
    const choice = choiceFor(choices, hunk);
    if (choice !== 'new') take(a, hunk.a0, hunk.a1);
    if (choice !== 'old') take(b, hunk.b0, hunk.b1);
    at = hunk.b1;
  }
  take(b, at, b.length);
  return out;
}

/** What the choices do to a moved block: it should end up in the result exactly once. */
export function moveProblem(move: Move, hunks: Hunk[], choices: Choices): 'missing' | 'twice' | null {
  const atOldPlace = choiceFor(choices, hunks[move.from]!) !== 'new';
  const atNewPlace = choiceFor(choices, hunks[move.to]!) !== 'old';
  if (atOldPlace === atNewPlace) return atOldPlace ? 'twice' : 'missing';
  return null;
}
