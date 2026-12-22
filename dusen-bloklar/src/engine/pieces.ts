/** 0 = empty, 1 = rock, 2 = rock holding a crystal. */
export type Matrix = readonly (readonly number[])[];

export interface Shape {
  name: string;
  matrix: Matrix;
  /** Bigger, awkward rocks only join the bag from this level on. */
  fromLevel: number;
  color: string;
}

const shape = (name: string, rows: string[], fromLevel: number, color: string): Shape => ({
  name,
  matrix: rows.map((row) => [...row].map((c) => (c === '#' ? 1 : 0))),
  fromLevel,
  color,
});

/** Mixed sizes, from 2 to 5 cells: small rocks plug gaps, big ones build layers. */
export const SHAPES: readonly Shape[] = [
  shape('Pebble', ['##'], 1, '#cdb27c'),
  shape('Bar', ['###'], 1, '#5b8fb9'),
  shape('Elbow', ['#.', '##'], 1, '#d99a2b'),
  shape('Slab', ['##', '##'], 1, '#c2603f'),
  shape('Tee', ['.#.', '###'], 1, '#8d6bb8'),
  shape('Hook', ['#..', '###'], 1, '#2f9e7e'),
  shape('Mirror hook', ['..#', '###'], 1, '#d07a93'),
  shape('Step', ['.##', '##.'], 2, '#7c9a4a'),
  shape('Mirror step', ['##.', '.##'], 2, '#4f6bc4'),
  shape('Boulder', ['##', '##', '#.'], 3, '#a8553f'),
  shape('Arch', ['###', '#.#'], 4, '#a7a294'),
];

export const DRILL_MATRIX: Matrix = [[1]];

/** Rotation = transpose + reverse. Crystals travel with the matrix, so no extra bookkeeping. */
export function rotateCW(m: Matrix): Matrix {
  return m[0]!.map((_, c) => m.map((row) => row[c]!).reverse());
}

export function rotateCCW(m: Matrix): Matrix {
  return m[0]!.map((_, c) => m.map((row) => row[row.length - 1 - c]!));
}

/** Puts a crystal into the n-th rock cell (reading order, wraps around). */
export function withCrystal(m: Matrix, n: number): Matrix {
  const size = m.flat().filter(Boolean).length;
  let index = 0;
  return m.map((row) => row.map((v) => (v && index++ === n % size ? 2 : v)));
}
