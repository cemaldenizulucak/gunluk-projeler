import { mulberry32, shuffle } from './random';
import { countSolutions, solve, solveWithSingles } from './solver';
import { CELLS, countClues, emptyGrid, type Grid } from './sudoku';

export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert';
export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard', 'expert'];

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
  expert: 'Expert',
};

/**
 * How many clues to aim for, and whether the puzzle must be solvable with "singles" only
 * (the two techniques every beginner knows). Hard and expert puzzles need deeper reasoning.
 */
const PROFILE: Record<Difficulty, { clues: number; singlesOnly: boolean }> = {
  easy: { clues: 40, singlesOnly: true },
  medium: { clues: 33, singlesOnly: true },
  hard: { clues: 28, singlesOnly: false },
  expert: { clues: 24, singlesOnly: false },
};

export interface Puzzle {
  puzzle: Grid;
  solution: Grid;
  difficulty: Difficulty;
  seed: number;
}

/** A random complete, valid grid: solve an empty board with a shuffled digit order. */
export function fullGrid(random: () => number): Grid {
  const { solution } = solve(emptyGrid(), { random });
  return solution!;
}

/**
 * Generates a puzzle with exactly one solution. Starts from a full grid and removes clues in a
 * seeded random order, putting a clue back whenever removing it would allow a second solution
 * (or, for easy/medium, would require more than singles to solve).
 */
export function generate(difficulty: Difficulty, seed: number): Puzzle {
  // Hard and expert must actually need more than singles; retry with derived seeds until one does.
  // Still deterministic: the same seed always walks the same attempts.
  let attempt = carve(difficulty, seed, 0);
  for (let k = 1; k < 30 && !PROFILE[difficulty].singlesOnly && solveWithSingles(attempt.puzzle).solved; k++) {
    attempt = carve(difficulty, seed, k);
  }
  return attempt;
}

function carve(difficulty: Difficulty, seed: number, attempt: number): Puzzle {
  const random = mulberry32(seed + attempt * 1_000_003);
  const { clues, singlesOnly } = PROFILE[difficulty];
  const solution = fullGrid(random);
  const puzzle = solution.slice();
  const order = shuffle(
    Array.from({ length: CELLS }, (_, i) => i),
    random,
  );
  for (const i of order) {
    if (countClues(puzzle) <= clues) break;
    const keep = puzzle[i]!;
    puzzle[i] = 0;
    const ok = singlesOnly ? solveWithSingles(puzzle).solved : countSolutions(puzzle) === 1;
    if (!ok) puzzle[i] = keep;
  }
  return { puzzle, solution, difficulty, seed };
}
