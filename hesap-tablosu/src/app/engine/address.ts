/** Sheet size. A fixed size keeps every cell addressable by one integer key. */
export const COLS = 26;
export const ROWS = 200;

export interface Rect {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
}

export const keyOf = (r: number, c: number): number => r * COLS + c;
export const rowOf = (key: number): number => Math.floor(key / COLS);
export const colOf = (key: number): number => key % COLS;
export const inSheet = (r: number, c: number): boolean => r >= 0 && c >= 0 && r < ROWS && c < COLS;

/** 0 → A, 25 → Z, 26 → AA. */
export function colName(c: number): string {
  let name = '';
  for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  }
  return name;
}

export function colIndex(name: string): number {
  let n = 0;
  for (const ch of name.toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}

export const cellName = (r: number, c: number): string => `${colName(c)}${r + 1}`;
export const keyName = (key: number): string => cellName(rowOf(key), colOf(key));

export function rectName(rect: Rect): string {
  const a = cellName(rect.r1, rect.c1);
  const b = cellName(rect.r2, rect.c2);
  return a === b ? a : `${a}:${b}`;
}

export const rectOf = (r1: number, c1: number, r2: number, c2: number): Rect => ({
  r1: Math.min(r1, r2),
  c1: Math.min(c1, c2),
  r2: Math.max(r1, r2),
  c2: Math.max(c1, c2),
});

export const contains = (rect: Rect, r: number, c: number): boolean =>
  r >= rect.r1 && r <= rect.r2 && c >= rect.c1 && c <= rect.c2;

export const rectSize = (rect: Rect): number => (rect.r2 - rect.r1 + 1) * (rect.c2 - rect.c1 + 1);

export function* keysIn(rect: Rect): Generator<number> {
  for (let r = rect.r1; r <= rect.r2; r++) {
    for (let c = rect.c1; c <= rect.c2; c++) yield keyOf(r, c);
  }
}

/** A cell reference as written in a formula; `$` marks the anchored parts. */
export interface Ref {
  r: number;
  c: number;
  absR: boolean;
  absC: boolean;
}

export function parseRef(text: string): Ref | null {
  const m = /^(\$?)([A-Za-z]{1,3})(\$?)([1-9]\d{0,6})$/.exec(text);
  return m ? { absC: !!m[1], c: colIndex(m[2]), absR: !!m[3], r: Number(m[4]) - 1 } : null;
}

export const refText = (ref: Ref): string =>
  `${ref.absC ? '$' : ''}${colName(ref.c)}${ref.absR ? '$' : ''}${ref.r + 1}`;
