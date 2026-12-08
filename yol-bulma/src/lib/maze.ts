import { EMPTY, WALL, WEIGHT, type Grid } from './grid';

/** Small seeded PRNG (mulberry32), so a seed always draws the same maze. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Perfect maze with a randomized depth-first search ("recursive backtracker").
 * Rooms sit on odd rows/columns; start goes top-left and goal bottom-right,
 * so a path between them always exists. Works on any size; odd sizes look best.
 */
export function generateMaze(grid: Grid, seed: number): Grid {
  const { rows, cols } = grid;
  const rand = rng(seed);
  const cells = new Uint8Array(rows * cols).fill(WALL);
  const roomRows = Math.floor((rows - 1) / 2);
  const roomCols = Math.floor((cols - 1) / 2);
  const at = (r: number, c: number) => (2 * r + 1) * cols + (2 * c + 1);
  const seen = new Uint8Array(roomRows * roomCols);
  const stack: [number, number][] = [[0, 0]];
  seen[0] = 1;
  cells[at(0, 0)] = EMPTY;

  while (stack.length > 0) {
    const [r, c] = stack[stack.length - 1]!;
    const options = (
      [
        [r - 1, c],
        [r + 1, c],
        [r, c - 1],
        [r, c + 1],
      ] as [number, number][]
    ).filter(([nr, nc]) => nr >= 0 && nr < roomRows && nc >= 0 && nc < roomCols && !seen[nr * roomCols + nc]);
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const [nr, nc] = options[Math.floor(rand() * options.length)]!;
    seen[nr * roomCols + nc] = 1;
    cells[at(nr, nc)] = EMPTY;
    cells[(r + nr + 1) * cols + (c + nc + 1)] = EMPTY; // knock down the wall between the rooms
    stack.push([nr, nc]);
  }

  const start = at(0, 0);
  const goal = at(roomRows - 1, roomCols - 1);
  return { rows, cols, cells, start, goal };
}

/** Scatters walls (and optionally heavy cells) at random, never on start or goal. */
export function randomFill(grid: Grid, seed: number, wallDensity = 0.28, weightDensity = 0): Grid {
  const rand = rng(seed);
  const cells = new Uint8Array(grid.cells.length);
  for (let i = 0; i < cells.length; i++) {
    if (i === grid.start || i === grid.goal) continue;
    const x = rand();
    cells[i] = x < wallDensity ? WALL : x < wallDensity + weightDensity ? WEIGHT : EMPTY;
  }
  return { ...grid, cells };
}
