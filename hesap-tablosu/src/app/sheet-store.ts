import { Injectable, computed, signal } from '@angular/core';
import {
  COLS,
  ROWS,
  colOf,
  keyName,
  keyOf,
  keysIn,
  parseRef,
  rectOf,
  rowOf,
  type Rect,
} from './engine/address';
import { parseTable, toTable } from './engine/csv';
import {
  MAX_DECIMALS,
  defaultAlign,
  displayValue,
  impliedFormat,
  type Align,
  type CellFormat,
  type NumberStyle,
} from './engine/format';
import { adjustForLines, followMove, shiftFormula, type Axis } from './engine/rewrite';
import { Sheet, type RecalcReport } from './engine/sheet';
import { DEFAULT_WIDTH, TEMPLATES, type SheetData } from './engine/templates';
import { CellError, numberText, type Scalar } from './engine/values';
import { loadSheet, saveSheet } from './storage';

export interface Pos {
  r: number;
  c: number;
}

interface CellChange {
  raw?: string;
  /** null removes the format. */
  format?: CellFormat | null;
}

type Changes = Map<number, CellChange>;

/** Every edit is a patch that knows both directions, so undo works the same for all of them. */
interface Patch {
  before: Changes;
  after: Changes;
  widths?: { before: number[]; after: number[] };
  selection: Rect;
}

interface Clip {
  text: string;
  rect: Rect;
  cut: boolean;
  cells: { raw: string; format: CellFormat | null }[];
}

export interface Summary {
  count: number;
  numbers: number;
  sum: number;
  average: number;
}

const MAX_UNDO = 200;
const NOTHING: RecalcReport = { order: [], formulas: 0, ms: 0 };

/**
 * The sheet as the interface sees it. The engine is plain mutable TypeScript; bumping `version`
 * after each change tells every computed() that reads through this store to look again.
 */
@Injectable({ providedIn: 'root' })
export class SheetStore {
  private readonly sheet = new Sheet();
  private readonly formats = new Map<number, CellFormat>();
  private readonly undoStack: Patch[] = [];
  private readonly redoStack: Patch[] = [];
  private clip: Clip | null = null;

  readonly version = signal(0);
  readonly widths = signal<number[]>(Array<number>(COLS).fill(DEFAULT_WIDTH));
  /** The cell that receives typing. */
  readonly active = signal<Pos>({ r: 0, c: 0 });
  /** The opposite corner of the selection. */
  readonly head = signal<Pos>({ r: 0, c: 0 });
  readonly report = signal<RecalcReport>(NOTHING);
  readonly saved = signal(true);
  readonly cutRect = signal<Rect | null>(null);

  readonly selection = computed(() => {
    const a = this.active();
    const h = this.head();
    return rectOf(a.r, a.c, h.r, h.c);
  });
  readonly activeKey = computed(() => keyOf(this.active().r, this.active().c));
  readonly canUndo = computed(() => this.version() >= 0 && this.undoStack.length > 0);
  readonly canRedo = computed(() => this.version() >= 0 && this.redoStack.length > 0);
  readonly activeFormat = computed(() => this.format(this.activeKey()));

  readonly summary = computed<Summary>(() => {
    this.version();
    let count = 0;
    let numbers = 0;
    let sum = 0;
    for (const key of keysIn(this.selection())) {
      const v = this.sheet.value(key);
      if (v !== null) count++;
      if (typeof v === 'number') {
        numbers++;
        sum += v;
      }
    }
    return { count, numbers, sum, average: numbers ? sum / numbers : 0 };
  });

  constructor() {
    this.load(loadSheet() ?? TEMPLATES[0].build());
  }

  // ── Reading ────────────────────────────────────────────────────────────────

  raw(key: number): string {
    this.version();
    return this.sheet.raw(key);
  }

  value(key: number): Scalar {
    this.version();
    return this.sheet.value(key);
  }

  format(key: number): CellFormat {
    this.version();
    return this.formats.get(key) ?? {};
  }

  display(key: number): string {
    return displayValue(this.value(key), this.format(key));
  }

  align(key: number): Align {
    return this.format(key).align ?? defaultAlign(this.value(key));
  }

  precedents(key: number): { cells: number[]; ranges: Rect[] } {
    this.version();
    return this.sheet.precedents(key);
  }

  dependents(key: number): number[] {
    this.version();
    return this.sheet.dependents(key);
  }

  // ── Selection ──────────────────────────────────────────────────────────────

  select(r: number, c: number, extend = false): void {
    const pos = { r: clamp(r, ROWS), c: clamp(c, COLS) };
    if (!extend) this.active.set(pos);
    this.head.set(pos);
  }

  selectRect(rect: Rect): void {
    this.active.set({ r: rect.r1, c: rect.c1 });
    this.head.set({ r: rect.r2, c: rect.c2 });
  }

  move(dr: number, dc: number, extend = false): void {
    const from = extend ? this.head() : this.active();
    this.select(from.r + dr, from.c + dc, extend);
  }

  /** Ctrl+arrow: to the edge of the current block, or on to the next one. */
  jump(dr: number, dc: number, extend = false): void {
    let { r, c } = extend ? this.head() : this.active();
    const inside = (): boolean => r + dr >= 0 && r + dr < ROWS && c + dc >= 0 && c + dc < COLS;
    const filled = (rr: number, cc: number): boolean => this.sheet.raw(keyOf(rr, cc)) !== '';
    if (!inside()) return;
    const inBlock = filled(r, c) && filled(r + dr, c + dc);
    do {
      r += dr;
      c += dc;
    } while (inside() && (inBlock ? filled(r + dr, c + dc) : !filled(r, c)));
    this.select(r, c, extend);
  }

  /** The smallest block from A1 that holds everything. */
  usedRect(): Rect {
    let r2 = 0;
    let c2 = 0;
    for (const key of this.sheet.keys()) {
      r2 = Math.max(r2, rowOf(key));
      c2 = Math.max(c2, colOf(key));
    }
    return { r1: 0, c1: 0, r2, c2 };
  }

  // ── Editing ────────────────────────────────────────────────────────────────

  setCell(key: number, raw: string): void {
    const change: CellChange = { raw };
    const implied = this.formats.has(key) ? null : impliedFormat(raw);
    if (implied) change.format = implied;
    this.commit(new Map([[key, change]]));
  }

  clearSelection(): void {
    this.commit(this.eachSelected(() => ({ raw: '' })));
  }

  patchFormat(patch: CellFormat): void {
    this.commit(
      this.eachSelected((key) => ({ format: clean({ ...this.formats.get(key), ...patch }) })),
    );
  }

  toggleBold(): void {
    this.patchFormat({ bold: this.activeFormat().bold ? undefined : true });
  }

  setStyle(style: NumberStyle): void {
    this.patchFormat({ style: style === 'auto' ? undefined : style, decimals: undefined });
  }

  changeDecimals(by: number): void {
    const { style, decimals } = this.activeFormat();
    const current =
      decimals ??
      (style ? 2 : (displayValue(this.value(this.activeKey())).split('.')[1]?.length ?? 0));
    this.patchFormat({ decimals: Math.max(0, Math.min(MAX_DECIMALS, current + by)) });
  }

  /** Copies the first row (or column) of the selection over the rest of it. */
  fill(axis: Axis): void {
    const s = this.selection();
    this.commit(
      this.eachSelected((key) => {
        const dr = axis === 'row' ? rowOf(key) - s.r1 : 0;
        const dc = axis === 'col' ? colOf(key) - s.c1 : 0;
        const from = keyOf(rowOf(key) - dr, colOf(key) - dc);
        return {
          raw: shiftFormula(this.sheet.raw(from), dr, dc),
          format: this.formats.get(from) ?? null,
        };
      }),
    );
  }

  /** Inserts empty lines before the selection. False when that would push data off the sheet. */
  insertLines(axis: Axis): boolean {
    const [at, count] = this.selectedLines(axis);
    const limit = axis === 'row' ? ROWS : COLS;
    const used = this.usedRect();
    if ((axis === 'row' ? used.r2 : used.c2) + count >= limit && this.sheet.keys().length)
      return false;
    this.moveLines(axis, at, count);
    return true;
  }

  deleteLines(axis: Axis): void {
    const [at, count] = this.selectedLines(axis);
    this.moveLines(axis, at, -count);
    this.select(axis === 'row' ? at : this.active().r, axis === 'col' ? at : this.active().c);
  }

  private selectedLines(axis: Axis): [at: number, count: number] {
    const s = this.selection();
    return axis === 'row' ? [s.r1, s.r2 - s.r1 + 1] : [s.c1, s.c2 - s.c1 + 1];
  }

  private moveLines(axis: Axis, at: number, count: number): void {
    const target = (key: number): number | null => {
      const n = axis === 'row' ? rowOf(key) : colOf(key);
      if (count < 0 && n >= at && n < at - count) return null;
      const next = n >= at ? n + count : n;
      if (next >= (axis === 'row' ? ROWS : COLS)) return null;
      return axis === 'row' ? keyOf(next, colOf(key)) : keyOf(rowOf(key), next);
    };
    const changes: Changes = new Map();
    const touched = new Set([...this.sheet.keys(), ...this.formats.keys()]);
    for (const key of touched) changes.set(key, { raw: '', format: null });
    for (const key of touched) {
      const to = target(key);
      if (to === null) continue;
      changes.set(to, {
        raw: adjustForLines(this.sheet.raw(key), axis, at, count),
        format: this.formats.get(key) ?? null,
      });
    }
    let widths: number[] | undefined;
    if (axis === 'col') {
      widths = [...this.widths()];
      if (count > 0) widths.splice(at, 0, ...Array<number>(count).fill(DEFAULT_WIDTH));
      else widths.splice(at, -count);
      widths = Array.from({ length: COLS }, (_, i) => widths![i] ?? DEFAULT_WIDTH);
    }
    this.commit(changes, widths);
  }

  /** Records a finished column resize; `before` is the state when the drag began. */
  commitWidths(before: number[]): void {
    const after = this.widths();
    if (before.every((w, i) => w === after[i])) return;
    this.push({
      before: new Map(),
      after: new Map(),
      widths: { before, after },
      selection: this.selection(),
    });
    this.touch();
  }

  // ── Clipboard ──────────────────────────────────────────────────────────────

  /** Remembers the selection and returns it as tab-separated text for the system clipboard. */
  copy(cut: boolean): string {
    const rect = this.selection();
    const text = toTable(
      this.rowsOf(rect, (key) => this.display(key)),
      '\t',
    );
    this.clip = {
      text,
      rect,
      cut,
      cells: Array.from(keysIn(rect), (key) => ({
        raw: this.sheet.raw(key),
        format: this.formats.get(key) ?? null,
      })),
    };
    this.cutRect.set(cut ? rect : null);
    return text;
  }

  /**
   * Pastes at the selection. When the text is what this sheet copied last, formulas and formats
   * come along; otherwise it is read as a table from another program. Returns false if part was cut off.
   */
  paste(text: string): boolean {
    const clip = this.clip;
    if (clip && normalize(text) === normalize(clip.text))
      return clip.cut ? this.pasteCut(clip) : this.pasteCopy(clip);
    const rows = parseTable(text, '\t');
    if (!rows.length) return true;
    return this.putRows(rows, this.selection().r1, this.selection().c1);
  }

  private pasteCopy(clip: Clip): boolean {
    const h = clip.rect.r2 - clip.rect.r1 + 1;
    const w = clip.rect.c2 - clip.rect.c1 + 1;
    const s = this.selection();
    // A selection that is a whole multiple of the copied block gets it repeated.
    const fit = (selected: number, size: number): number =>
      selected % size === 0 ? selected : size;
    const rows = fit(s.r2 - s.r1 + 1, h);
    const cols = fit(s.c2 - s.c1 + 1, w);
    const changes: Changes = new Map();
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const r = s.r1 + i;
        const c = s.c1 + j;
        if (r >= ROWS || c >= COLS) continue;
        const from = clip.cells[(i % h) * w + (j % w)];
        const dr = r - clip.rect.r1 - (i % h);
        const dc = c - clip.rect.c1 - (j % w);
        changes.set(keyOf(r, c), { raw: shiftFormula(from.raw, dr, dc), format: from.format });
      }
    }
    this.commit(changes);
    this.selectRect({
      r1: s.r1,
      c1: s.c1,
      r2: clamp(s.r1 + rows - 1, ROWS),
      c2: clamp(s.c1 + cols - 1, COLS),
    });
    return s.r1 + rows <= ROWS && s.c1 + cols <= COLS;
  }

  private pasteCut(clip: Clip): boolean {
    const s = this.selection();
    const { rect } = clip;
    const dr = s.r1 - rect.r1;
    const dc = s.c1 - rect.c1;
    if (rect.r2 + dr >= ROWS || rect.c2 + dc >= COLS) return false;
    const changes: Changes = new Map();
    for (const key of this.sheet.keys())
      changes.set(key, { raw: followMove(this.sheet.raw(key), rect, dr, dc) });
    for (const key of keysIn(rect)) changes.set(key, { raw: '', format: null });
    let i = 0;
    for (const key of keysIn(rect)) {
      const { raw, format } = clip.cells[i++];
      changes.set(keyOf(rowOf(key) + dr, colOf(key) + dc), {
        raw: followMove(raw, rect, dr, dc),
        format,
      });
    }
    this.commit(changes);
    this.selectRect({ r1: s.r1, c1: s.c1, r2: rect.r2 + dr, c2: rect.c2 + dc });
    return true;
  }

  private putRows(rows: string[][], r0: number, c0: number): boolean {
    const changes: Changes = new Map();
    let width = 1;
    let fits = true;
    rows.forEach((row, i) =>
      row.forEach((raw, j) => {
        const r = r0 + i;
        const c = c0 + j;
        if (r >= ROWS || c >= COLS) {
          if (raw !== '') fits = false;
          return;
        }
        width = Math.max(width, j + 1);
        const key = keyOf(r, c);
        const implied = this.formats.has(key) ? null : impliedFormat(raw);
        changes.set(key, implied ? { raw, format: implied } : { raw });
      }),
    );
    this.commit(changes);
    this.selectRect({ r1: r0, c1: c0, r2: clamp(r0 + rows.length - 1, ROWS), c2: c0 + width - 1 });
    return fits;
  }

  // ── Whole sheet ────────────────────────────────────────────────────────────

  /** Replaces everything as one step, so it can be undone. */
  replaceWith(data: SheetData): void {
    const changes: Changes = new Map();
    for (const key of [...this.sheet.keys(), ...this.formats.keys()])
      changes.set(key, { raw: '', format: null });
    for (const [key, change] of toChanges(data))
      changes.set(key, { raw: '', format: null, ...change });
    this.commit(changes, data.widths);
    this.select(0, 0);
  }

  importRows(rows: string[][]): boolean {
    const blank = TEMPLATES[TEMPLATES.length - 1].build();
    let fits = true;
    rows.forEach((row, r) =>
      row.forEach((raw, c) => {
        if (raw === '') return;
        if (r >= ROWS || c >= COLS) {
          fits = false;
          return;
        }
        const name = keyName(keyOf(r, c));
        blank.cells[name] = raw;
        const implied = impliedFormat(raw);
        if (implied) blank.formats[name] = implied;
      }),
    );
    this.replaceWith(blank);
    return fits;
  }

  exportCsv(formulas: boolean): string {
    const plain = (key: number): string => {
      const v = this.sheet.value(key);
      return typeof v === 'number'
        ? numberText(v)
        : v instanceof CellError
          ? v.code
          : displayValue(v);
    };
    return toTable(
      this.rowsOf(this.usedRect(), (key) => (formulas ? this.sheet.raw(key) : plain(key))),
      ',',
    );
  }

  snapshot(): SheetData {
    const cells: SheetData['cells'] = {};
    const formats: SheetData['formats'] = {};
    for (const key of this.sheet.keys()) cells[keyName(key)] = this.sheet.raw(key);
    for (const [key, format] of this.formats) formats[keyName(key)] = format;
    return { cells, formats, widths: this.widths() };
  }

  // ── History ────────────────────────────────────────────────────────────────

  undo(): void {
    const patch = this.undoStack.pop();
    if (!patch) return;
    this.redoStack.push(patch);
    this.write(patch.before, patch.widths?.before);
    this.selectRect(patch.selection);
  }

  redo(): void {
    const patch = this.redoStack.pop();
    if (!patch) return;
    this.undoStack.push(patch);
    this.write(patch.after, patch.widths?.after);
    this.selectRect(patch.selection);
  }

  private commit(changes: Changes, widths?: number[]): void {
    const before: Changes = new Map();
    const after: Changes = new Map();
    for (const [key, change] of changes) {
      const raw = this.sheet.raw(key);
      const format = this.formats.get(key) ?? null;
      const old: CellChange = {};
      const next: CellChange = {};
      if (change.raw !== undefined && change.raw !== raw) {
        old.raw = raw;
        next.raw = change.raw;
      }
      if (change.format !== undefined && !sameFormat(change.format, format)) {
        old.format = format;
        next.format = change.format;
      }
      if (Object.keys(next).length) {
        before.set(key, old);
        after.set(key, next);
      }
    }
    const resized = widths && widths.some((w, i) => w !== this.widths()[i]);
    if (!after.size && !resized) return;
    this.push({
      before,
      after,
      widths: resized ? { before: this.widths(), after: widths } : undefined,
      selection: this.selection(),
    });
    this.write(after, resized ? widths : undefined);
  }

  private push(patch: Patch): void {
    this.undoStack.push(patch);
    if (this.undoStack.length > MAX_UNDO) this.undoStack.shift();
    this.redoStack.length = 0;
  }

  private write(changes: Changes, widths?: number[]): void {
    const edits: [number, string][] = [];
    for (const [key, { raw, format }] of changes) {
      if (raw !== undefined) edits.push([key, raw]);
      if (format === null) this.formats.delete(key);
      else if (format) this.formats.set(key, format);
    }
    if (edits.length) this.report.set(this.sheet.set(edits));
    if (widths) this.widths.set(widths);
    // After any change the cut block may no longer hold what was cut.
    if (this.clip?.cut) this.clip = null;
    this.cutRect.set(null);
    this.touch();
  }

  private touch(): void {
    this.version.update((v) => v + 1);
    this.saved.set(saveSheet(this.snapshot()));
  }

  private load(data: SheetData): void {
    const changes = toChanges(data);
    for (const [key, { format }] of changes) if (format) this.formats.set(key, format);
    this.sheet.set([...changes].map(([key, { raw }]) => [key, raw ?? ''] as const));
    this.widths.set(data.widths);
  }

  private eachSelected(change: (key: number) => CellChange): Changes {
    return new Map(Array.from(keysIn(this.selection()), (key) => [key, change(key)]));
  }

  private rowsOf(rect: Rect, cell: (key: number) => string): string[][] {
    const rows: string[][] = [];
    for (let r = rect.r1; r <= rect.r2; r++) {
      rows.push(
        Array.from({ length: rect.c2 - rect.c1 + 1 }, (_, j) => cell(keyOf(r, rect.c1 + j))),
      );
    }
    return rows;
  }
}

const clamp = (n: number, size: number): number => Math.max(0, Math.min(size - 1, n));
/** Clipboards may change line endings or add a final one. */
const normalize = (text: string): string => text.replace(/\r\n/g, '\n').replace(/\n$/, '');

function clean(format: CellFormat): CellFormat | null {
  const kept = Object.entries(format).filter(([, v]) => v !== undefined);
  return kept.length ? (Object.fromEntries(kept) as CellFormat) : null;
}

function sameFormat(a: CellFormat | null, b: CellFormat | null): boolean {
  return (
    a?.style === b?.style &&
    a?.decimals === b?.decimals &&
    a?.bold === b?.bold &&
    a?.align === b?.align
  );
}

function toChanges(data: SheetData): Changes {
  const changes: Changes = new Map();
  const at = (name: string): CellChange => {
    const { r, c } = parseRef(name)!;
    const key = keyOf(r, c);
    const change = changes.get(key) ?? {};
    changes.set(key, change);
    return change;
  };
  for (const [name, raw] of Object.entries(data.cells)) at(name).raw = raw;
  for (const [name, format] of Object.entries(data.formats)) at(name).format = format;
  return changes;
}
