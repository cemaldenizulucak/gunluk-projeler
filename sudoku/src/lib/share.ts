import { DIFFICULTIES, type Difficulty } from './generator';
import { gridToString, parseGrid, type Grid } from './sudoku';

export type Shared = { kind: 'seed'; difficulty: Difficulty; seed: number } | { kind: 'grid'; grid: Grid };

/** "#hard-482913" for generated puzzles (tiny and readable), "#p=..3.." for hand-entered ones. */
export function toHash(s: Shared): string {
  return s.kind === 'seed' ? `#${s.difficulty}-${s.seed}` : `#p=${gridToString(s.grid)}`;
}

export function fromHash(hash: string): Shared | null {
  const h = decodeURIComponent(hash.replace(/^#/, ''));
  const seed = /^(easy|medium|hard|expert)-(\d{1,9})$/.exec(h);
  if (seed && DIFFICULTIES.includes(seed[1] as Difficulty)) return { kind: 'seed', difficulty: seed[1] as Difficulty, seed: Number(seed[2]) };
  if (h.startsWith('p=')) {
    const grid = parseGrid(h.slice(2));
    if (grid) return { kind: 'grid', grid };
  }
  return null;
}
