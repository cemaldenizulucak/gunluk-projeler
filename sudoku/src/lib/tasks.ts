import { generate, type Difficulty, type Puzzle } from './generator';
import { solve } from './solver';
import type { Grid } from './sudoku';

export type Request = { type: 'generate'; difficulty: Difficulty; seed: number } | { type: 'solve'; grid: Grid };

export interface SolveReport {
  solution: Grid | null;
  /** 0 = none, 1 = unique, 2 = several. */
  count: number;
  steps: number;
  ms: number;
  aborted: boolean;
}

export type Response<R extends Request> = R extends { type: 'generate' } ? Puzzle : SolveReport;

/** The actual work, shared by the Web Worker and the synchronous fallback. */
export function runTask(req: Request): Puzzle | SolveReport {
  if (req.type === 'generate') return generate(req.difficulty, req.seed);
  const t0 = performance.now();
  const r = solve(req.grid, { limit: 2 });
  return { solution: r.solution, count: r.count, steps: r.steps, ms: performance.now() - t0, aborted: r.aborted };
}
