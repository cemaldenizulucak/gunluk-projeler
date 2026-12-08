import { createGrid, toIndex, WALL, type Grid } from '../lib/grid';

/**
 * Builds a grid from a picture: '.' empty, '#' wall, 'h' heavy, 'S' start, 'G' goal.
 */
export function fromAscii(rows: string[]): Grid {
  const grid = createGrid(rows.length, rows[0]!.length);
  rows.forEach((line, r) =>
    [...line].forEach((ch, c) => {
      const i = toIndex(grid, r, c);
      if (ch === '#') grid.cells[i] = WALL;
      if (ch === 'h') grid.cells[i] = 2;
      if (ch === 'S') grid.start = i;
      if (ch === 'G') grid.goal = i;
    }),
  );
  return grid;
}
