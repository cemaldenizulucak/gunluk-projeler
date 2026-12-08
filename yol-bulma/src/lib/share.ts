import { EMPTY, SIZES, WALL, WEIGHT, type Grid } from './grid';

/**
 * Compact text form of a grid for share links and localStorage:
 *   v1.<rows>x<cols>.<start>.<goal>.<run-length cells>
 * Cells are runs like "35e3w1h" (35 empty, 3 walls, 1 heavy).
 */
const CODE = { [EMPTY]: 'e', [WALL]: 'w', [WEIGHT]: 'h' } as Record<number, string>;
const VALUE: Record<string, number> = { e: EMPTY, w: WALL, h: WEIGHT };

export function encodeGrid(grid: Grid): string {
  let runs = '';
  let i = 0;
  while (i < grid.cells.length) {
    const v = grid.cells[i]!;
    let j = i;
    while (j < grid.cells.length && grid.cells[j] === v) j++;
    runs += `${j - i}${CODE[v]}`;
    i = j;
  }
  return `v1.${grid.rows}x${grid.cols}.${grid.start}.${grid.goal}.${runs}`;
}

const ALLOWED = new Set(Object.values(SIZES).map((s) => `${s.rows}x${s.cols}`));

/** Parses a share code. Returns null for anything malformed instead of throwing. */
export function decodeGrid(text: string): Grid | null {
  const m = /^v1\.(\d+)x(\d+)\.(\d+)\.(\d+)\.((?:\d+[ewh])+)$/.exec(text.trim());
  if (!m) return null;
  const [, r, c, s, g, runs] = m;
  if (!ALLOWED.has(`${r}x${c}`)) return null;
  const rows = Number(r);
  const cols = Number(c);
  const start = Number(s);
  const goal = Number(g);
  const total = rows * cols;
  if (start >= total || goal >= total || start === goal) return null;

  const cells = new Uint8Array(total);
  let i = 0;
  for (const [, count, code] of runs!.matchAll(/(\d+)([ewh])/g)) {
    const n = Number(count);
    if (n === 0 || i + n > total) return null;
    cells.fill(VALUE[code!]!, i, i + n);
    i += n;
  }
  if (i !== total) return null;
  cells[start] = EMPTY;
  cells[goal] = EMPTY;
  return { rows, cols, cells, start, goal };
}

export function shareUrl(grid: Grid, base: string): string {
  const url = new URL(base);
  url.hash = `grid=${encodeGrid(grid)}`;
  return url.toString();
}

export function gridFromHash(hash: string): Grid | null {
  const value = new URLSearchParams(hash.replace(/^#/, '')).get('grid');
  return value ? decodeGrid(value) : null;
}
