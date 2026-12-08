import { colOf, rowOf, WALL, WEIGHT, type Grid } from './grid';

export interface Palette {
  bg: string;
  line: string;
  wall: string;
  weight: string;
  weightMark: string;
  visitedFrom: [number, number, number];
  visitedTo: [number, number, number];
  frontier: string;
  path: string;
  start: string;
  goal: string;
  cursor: string;
}

export const PALETTES: Record<'light' | 'dark', Palette> = {
  light: {
    bg: '#ffffff',
    line: '#e2e8f0',
    wall: '#1e293b',
    weight: '#fef3c7',
    weightMark: '#d97706',
    visitedFrom: [153, 246, 228],
    visitedTo: [165, 180, 252],
    frontier: '#2dd4bf',
    path: '#f59e0b',
    start: '#10b981',
    goal: '#f43f5e',
    cursor: '#0f766e',
  },
  dark: {
    bg: '#0b1120',
    line: '#1e293b',
    wall: '#94a3b8',
    weight: '#422006',
    weightMark: '#f59e0b',
    visitedFrom: [17, 94, 89],
    visitedTo: [55, 48, 163],
    frontier: '#5eead4',
    path: '#fbbf24',
    start: '#34d399',
    goal: '#fb7185',
    cursor: '#5eead4',
  },
};

export interface Frame {
  /** Visited cells, in order. */
  visited: readonly number[];
  shownVisited: number;
  path: readonly number[];
  shownPath: number;
  /** How many of the newest visited cells glow as the "frontier". */
  glow: number;
  cursor: number | null;
}

const mix = (a: [number, number, number], b: [number, number, number], t: number) =>
  `rgb(${a.map((v, k) => Math.round(v + (b[k]! - v) * t)).join(',')})`;

/** Paints the whole board. Pure apart from the canvas calls, so it is cheap to call every frame. */
export function drawBoard(ctx: CanvasRenderingContext2D, grid: Grid, cell: number, p: Palette, f: Frame) {
  const w = grid.cols * cell;
  const h = grid.rows * cell;
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, w, h);

  // Visited cells, coloured from first to last explored.
  const n = f.shownVisited;
  for (let k = 0; k < n; k++) {
    const i = f.visited[k]!;
    ctx.fillStyle = k >= n - f.glow && n < f.visited.length ? p.frontier : mix(p.visitedFrom, p.visitedTo, k / Math.max(1, f.visited.length - 1));
    ctx.fillRect(colOf(grid, i) * cell, rowOf(grid, i) * cell, cell, cell);
  }

  // Walls and heavy cells.
  const seen = new Uint8Array(grid.cells.length);
  for (let k = 0; k < n; k++) seen[f.visited[k]!] = 1;
  for (let i = 0; i < grid.cells.length; i++) {
    const v = grid.cells[i];
    if (v === WALL) {
      ctx.fillStyle = p.wall;
      ctx.fillRect(colOf(grid, i) * cell, rowOf(grid, i) * cell, cell, cell);
    } else if (v === WEIGHT) {
      const x = colOf(grid, i) * cell;
      const y = rowOf(grid, i) * cell;
      if (!seen[i]) {
        ctx.fillStyle = p.weight;
        ctx.fillRect(x, y, cell, cell);
      }
      ctx.strokeStyle = p.weightMark;
      ctx.lineWidth = Math.max(1, cell / 10);
      const m = cell * 0.28;
      ctx.strokeRect(x + m, y + m, cell - 2 * m, cell - 2 * m);
    }
  }

  // Grid lines.
  ctx.strokeStyle = p.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let c = 0; c <= grid.cols; c++) {
    ctx.moveTo(c * cell + 0.5, 0);
    ctx.lineTo(c * cell + 0.5, h);
  }
  for (let r = 0; r <= grid.rows; r++) {
    ctx.moveTo(0, r * cell + 0.5);
    ctx.lineTo(w, r * cell + 0.5);
  }
  ctx.stroke();

  // Path as a thick line through cell centres.
  if (f.shownPath > 1) {
    ctx.strokeStyle = p.path;
    ctx.lineWidth = Math.max(2, cell * 0.32);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let k = 0; k < f.shownPath; k++) {
      const i = f.path[k]!;
      const x = colOf(grid, i) * cell + cell / 2;
      const y = rowOf(grid, i) * cell + cell / 2;
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Start: a filled circle with an arrow. Goal: a target.
  const centre = (i: number) => [colOf(grid, i) * cell + cell / 2, rowOf(grid, i) * cell + cell / 2] as const;
  const [sx, sy] = centre(grid.start);
  ctx.fillStyle = p.start;
  ctx.beginPath();
  ctx.arc(sx, sy, cell * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.bg;
  ctx.beginPath();
  ctx.moveTo(sx - cell * 0.12, sy - cell * 0.2);
  ctx.lineTo(sx + cell * 0.2, sy);
  ctx.lineTo(sx - cell * 0.12, sy + cell * 0.2);
  ctx.closePath();
  ctx.fill();

  const [gx, gy] = centre(grid.goal);
  for (const [r, color] of [
    [0.44, p.goal],
    [0.3, p.bg],
    [0.16, p.goal],
  ] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(gx, gy, cell * r, 0, Math.PI * 2);
    ctx.fill();
  }

  if (f.cursor !== null) {
    ctx.strokeStyle = p.cursor;
    ctx.lineWidth = 2;
    ctx.strokeRect(colOf(grid, f.cursor) * cell + 1.5, rowOf(grid, f.cursor) * cell + 1.5, cell - 3, cell - 3);
  }
}
