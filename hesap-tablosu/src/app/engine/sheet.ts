import { colOf, contains, keyOf, keysIn, rectSize, rowOf, type Rect } from './address';
import { calcOrder } from './calc-order';
import { evaluate } from './evaluate';
import { dependenciesOf, parseFormula, type Node } from './parser';
import { CellError, parseNumber, type Scalar } from './values';

interface Entry {
  raw: string;
  value: Scalar;
  /** Only for formulas that parse. */
  tree?: Node;
  cells: number[];
  ranges: Rect[];
}

/** What the last change cost: which formulas ran, in which order. */
export interface RecalcReport {
  order: number[];
  formulas: number;
  ms: number;
}

/** Turns typed text into a value. A leading ' keeps the rest as text. */
export function parseInput(raw: string): Scalar {
  if (raw === '') return null;
  if (raw.startsWith("'")) return raw.slice(1);
  if (/^\s*(true|false)\s*$/i.test(raw)) return /true/i.test(raw);
  return parseNumber(raw) ?? raw;
}

export const isFormula = (raw: string): boolean => raw.length > 1 && raw.startsWith('=');

/**
 * The calculation engine: cells, the dependency graph between them, and incremental recalculation.
 * It knows nothing about Angular or the DOM.
 */
export class Sheet {
  private readonly entries = new Map<number, Entry>();
  /** cell → formulas that name it directly. */
  private readonly readers = new Map<number, Set<number>>();
  /** Formulas with at least one range. Checked by rectangle instead of one graph edge per cell. */
  private readonly rangeReaders = new Set<number>();
  private formulas = 0;

  raw(key: number): string {
    return this.entries.get(key)?.raw ?? '';
  }

  value(key: number): Scalar {
    return this.entries.get(key)?.value ?? null;
  }

  keys(): number[] {
    return [...this.entries.keys()];
  }

  /** Applies edits together and recalculates only the formulas they can affect. */
  set(edits: Iterable<readonly [number, string]>): RecalcReport {
    const start = performance.now();
    const changed: number[] = [];
    for (const [key, raw] of edits) {
      if (raw === this.raw(key)) continue;
      this.unlink(key);
      if (raw !== '') this.link(key, raw);
      changed.push(key);
    }

    const dirty = this.affectedBy(changed);
    const { order, cyclic } = calcOrder(dirty, (key) => this.precedentsWithin(key, dirty));
    for (const key of order) {
      const entry = this.entries.get(key)!;
      entry.value = cyclic.has(key)
        ? new CellError('#CYCLE!')
        : evaluate(entry.tree!, (k) => this.value(k));
    }
    return { order, formulas: this.formulas, ms: performance.now() - start };
  }

  /** Cells and ranges the formula in this cell reads. */
  precedents(key: number): { cells: number[]; ranges: Rect[] } {
    const entry = this.entries.get(key);
    return { cells: [...new Set(entry?.cells)], ranges: entry?.ranges ?? [] };
  }

  /** Formulas that read this cell directly. */
  dependents(key: number): number[] {
    const found = new Set(this.readers.get(key));
    const r = rowOf(key);
    const c = colOf(key);
    for (const reader of this.rangeReaders) {
      if (this.entries.get(reader)!.ranges.some((rect) => contains(rect, r, c))) found.add(reader);
    }
    return [...found].sort((a, b) => a - b);
  }

  private link(key: number, raw: string): void {
    const entry: Entry = { raw, value: null, cells: [], ranges: [] };
    this.entries.set(key, entry);
    if (!isFormula(raw)) {
      entry.value = parseInput(raw);
      return;
    }
    this.formulas++;
    try {
      entry.tree = parseFormula(raw.slice(1));
    } catch (e) {
      if (!(e instanceof CellError)) throw e;
      entry.value = e;
      return;
    }
    const deps = dependenciesOf(entry.tree);
    entry.cells = deps.cells.map(({ r, c }) => keyOf(r, c));
    entry.ranges = deps.ranges;
    for (const cell of entry.cells) {
      const set = this.readers.get(cell);
      if (set) set.add(key);
      else this.readers.set(cell, new Set([key]));
    }
    if (entry.ranges.length) this.rangeReaders.add(key);
  }

  private unlink(key: number): void {
    const entry = this.entries.get(key);
    if (!entry) return;
    if (isFormula(entry.raw)) this.formulas--;
    for (const cell of entry.cells) {
      const set = this.readers.get(cell);
      set?.delete(key);
      if (set?.size === 0) this.readers.delete(cell);
    }
    this.rangeReaders.delete(key);
    this.entries.delete(key);
  }

  /** The changed formulas plus everything downstream of the changed cells. */
  private affectedBy(changed: number[]): Set<number> {
    const dirty = new Set<number>();
    const seen = new Set(changed);
    const queue = [...changed];
    for (let i = 0; i < queue.length; i++) {
      const key = queue[i];
      if (this.entries.get(key)?.tree) dirty.add(key);
      for (const reader of this.dependents(key)) {
        if (seen.has(reader)) continue;
        seen.add(reader);
        queue.push(reader);
      }
    }
    return dirty;
  }

  private precedentsWithin(key: number, dirty: Set<number>): number[] {
    const { cells, ranges } = this.entries.get(key)!;
    const found = cells.filter((k) => dirty.has(k));
    for (const rect of ranges) {
      // Walk whichever is smaller: the range or the set of dirty cells.
      if (rectSize(rect) < dirty.size) {
        for (const k of keysIn(rect)) if (dirty.has(k)) found.push(k);
      } else {
        for (const k of dirty) if (contains(rect, rowOf(k), colOf(k))) found.push(k);
      }
    }
    return found;
  }
}
