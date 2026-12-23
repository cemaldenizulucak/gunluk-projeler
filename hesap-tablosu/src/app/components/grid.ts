import {
  ApplicationRef,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { EditSession } from '../edit-session';
import { COLS, ROWS, cellName, colName, colOf, keyOf, rowOf, type Rect } from '../engine/address';
import { displayValue } from '../engine/format';
import { CellError } from '../engine/values';
import { SheetStore, type Pos } from '../sheet-store';
import { MAX_WIDTH, MIN_WIDTH } from '../storage';
import { FormulaInput } from './formula-input';

const ROW_H = 26;
const HEAD_W = 44;
const OVERSCAN = 6;

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

@Component({
  selector: 'app-grid',
  imports: [FormulaInput],
  templateUrl: './grid.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-h-0', '(document:mouseup)': 'dragging = null' },
})
export class Grid {
  protected readonly store = inject(SheetStore);
  protected readonly session = inject(EditSession);
  private readonly appRef = inject(ApplicationRef);
  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');
  private readonly grid = viewChild.required<ElementRef<HTMLElement>>('grid');

  /** Something worth telling the person, e.g. a paste that did not fit. */
  readonly notice = output<string>();

  protected readonly ROWS = ROWS;
  protected readonly COLS = COLS;
  protected readonly ROW_H = ROW_H;
  protected readonly HEAD_W = HEAD_W;
  protected readonly bodyHeight = ROWS * ROW_H;

  private readonly scrollTop = signal(0);
  private readonly viewHeight = signal(600);
  protected dragging: 'select' | 'point' | null = null;

  /** Left edge of every column, plus the right edge of the last one. */
  private readonly edges = computed(() => {
    const edges = [HEAD_W];
    for (const w of this.store.widths()) edges.push(edges[edges.length - 1] + w);
    return edges;
  });
  protected readonly totalWidth = computed(() => this.edges()[COLS]);

  private readonly firstRow = computed(() =>
    Math.max(0, Math.floor(this.scrollTop() / ROW_H) - OVERSCAN),
  );
  private readonly lastRow = computed(() =>
    Math.min(ROWS - 1, Math.ceil((this.scrollTop() + this.viewHeight()) / ROW_H) + OVERSCAN),
  );
  protected readonly offset = computed(() => this.firstRow() * ROW_H);

  protected readonly columns = computed(() => {
    const s = this.store.selection();
    return this.store
      .widths()
      .map((width, c) => ({ c, width, name: colName(c), on: c >= s.c1 && c <= s.c2 }));
  });

  /** Only the rows near the viewport exist in the DOM. */
  protected readonly rows = computed(() => {
    const step = this.store.version();
    const fresh = new Set(this.store.report().order);
    const widths = this.store.widths();
    const rows = [];
    for (let r = this.firstRow(); r <= this.lastRow(); r++) {
      const cells = widths.map((width, c) => {
        const key = keyOf(r, c);
        const value = this.store.value(key);
        return {
          key,
          width,
          text: this.store.display(key),
          spill:
            typeof value === 'string' && this.store.align(key) === 'left'
              ? this.spillWidth(r, c, value)
              : null,
          align: this.store.align(key),
          bold: !!this.store.format(key).bold,
          error: value instanceof CellError ? value.message : null,
          number: typeof value === 'number',
          // Two identical animations: switching between them restarts the flash on every edit.
          flash: fresh.has(key) ? step % 2 : null,
        };
      });
      rows.push({ r, cells });
    }
    return rows;
  });

  protected readonly activeId = computed(() => {
    const { r } = this.store.active();
    return r >= this.firstRow() && r <= this.lastRow() ? this.cellId(this.store.activeKey()) : null;
  });
  protected readonly activeBox = computed(() => {
    const { r, c } = this.store.active();
    return this.boxOf({ r1: r, c1: c, r2: r, c2: c });
  });
  protected readonly selectionBox = computed(() => this.boxOf(this.store.selection()));
  protected readonly cutBox = computed(() => {
    const rect = this.store.cutRect();
    return rect && this.boxOf(rect);
  });
  protected readonly refBoxes = computed(() => {
    const seen = new Set<number>();
    return this.session.parts().flatMap((p) => {
      if (!p.rect || p.color === undefined || seen.has(p.color)) return [];
      seen.add(p.color);
      return [{ ...this.boxOf(p.rect), color: p.color }];
    });
  });
  protected readonly editorName = computed(() =>
    cellName(this.store.active().r, this.store.active().c),
  );

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.scroller().nativeElement;
      const measure = (): void => this.viewHeight.set(el.clientHeight || 600);
      measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  focus(): void {
    this.grid().nativeElement.focus({ preventScroll: true });
    this.reveal(this.store.head());
  }

  /** Scrolls just enough to show a cell next to the sticky headers. */
  reveal({ r, c }: Pos): void {
    const el = this.scroller().nativeElement;
    const top = r * ROW_H;
    const bottom = top + ROW_H * 2; // the header row takes one line
    if (top < el.scrollTop) el.scrollTop = top;
    else if (bottom > el.scrollTop + el.clientHeight) el.scrollTop = bottom - el.clientHeight;
    const left = this.edges()[c] - HEAD_W;
    const right = this.edges()[c + 1];
    if (left < el.scrollLeft) el.scrollLeft = left;
    else if (right > el.scrollLeft + el.clientWidth)
      el.scrollLeft = Math.min(left, right - el.clientWidth);
    this.onScroll();
  }

  protected onScroll(): void {
    this.scrollTop.set(this.scroller().nativeElement.scrollTop);
  }

  protected cellId(key: number): string {
    return `cell-${key}`;
  }

  /** Long text may run over the empty cells to its right. Null when it fits its own cell. */
  private spillWidth(r: number, c: number, text: string): number | null {
    const widths = this.store.widths();
    let room = widths[c];
    if (text.length * 6 < room) return null;
    for (let next = c + 1; next < COLS && this.store.value(keyOf(r, next)) === null; next++)
      room += widths[next];
    return room > widths[c] ? room - 2 : null;
  }

  protected isSelected(key: number): boolean {
    const s = this.store.selection();
    const r = rowOf(key);
    const c = colOf(key);
    return r >= s.r1 && r <= s.r2 && c >= s.c1 && c <= s.c2;
  }

  private boxOf(rect: Rect): Box {
    const edges = this.edges();
    return {
      left: edges[rect.c1],
      top: rect.r1 * ROW_H,
      width: edges[rect.c2 + 1] - edges[rect.c1],
      height: (rect.r2 - rect.r1 + 1) * ROW_H,
    };
  }

  // ── Mouse ──────────────────────────────────────────────────────────────────

  private cellUnder(event: MouseEvent): Pos | null {
    const key = (event.target as HTMLElement).closest<HTMLElement>('[data-key]')?.dataset['key'];
    return key === undefined ? null : { r: rowOf(Number(key)), c: colOf(Number(key)) };
  }

  protected onMouseDown(event: MouseEvent): void {
    const pos = this.cellUnder(event);
    if (!pos || event.button !== 0) return;
    event.preventDefault(); // keeps the caret in the formula while cells are being picked
    if (this.session.pointAt(pos)) {
      this.dragging = 'point';
      this.appRef.tick(); // the field must show the new reference before the next key arrives
      return;
    }
    this.session.commit();
    this.store.select(pos.r, pos.c, event.shiftKey);
    this.dragging = 'select';
    this.grid().nativeElement.focus({ preventScroll: true });
  }

  protected onMouseOver(event: MouseEvent): void {
    if (!this.dragging) return;
    const pos = this.cellUnder(event);
    if (!pos) return;
    if (this.dragging === 'point') this.session.pointAt(pos, true);
    else this.store.select(pos.r, pos.c, true);
  }

  protected onDoubleClick(event: MouseEvent): void {
    if (this.cellUnder(event) && !this.session.edit()) this.openEditor();
  }

  protected selectColumn(c: number, extend: boolean): void {
    this.session.commit();
    this.store.selectRect({ r1: 0, c1: extend ? this.store.active().c : c, r2: ROWS - 1, c2: c });
    this.grid().nativeElement.focus({ preventScroll: true });
  }

  protected selectRow(r: number, extend: boolean): void {
    this.session.commit();
    this.store.selectRect({ r1: extend ? this.store.active().r : r, c1: 0, r2: r, c2: COLS - 1 });
    this.grid().nativeElement.focus({ preventScroll: true });
  }

  protected startResize(event: PointerEvent, c: number): void {
    event.preventDefault();
    event.stopPropagation();
    const handle = event.target as HTMLElement;
    const before = this.store.widths();
    const startX = event.clientX;
    handle.setPointerCapture(event.pointerId);
    const move = (e: PointerEvent): void =>
      this.setWidth(before, c, before[c] + e.clientX - startX);
    const end = (): void => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      this.store.commitWidths(before);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  /** Double-click on a column edge: as wide as its longest value. */
  protected autoFit(c: number): void {
    const before = this.store.widths();
    let longest = 3;
    for (let r = 0; r <= this.store.usedRect().r2; r++) {
      longest = Math.max(
        longest,
        displayValue(this.store.value(keyOf(r, c)), this.store.format(keyOf(r, c))).length,
      );
    }
    this.setWidth(before, c, longest * 7.5 + 18);
    this.store.commitWidths(before);
  }

  private setWidth(widths: number[], c: number, width: number): void {
    const w = Math.round(Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, width)));
    this.store.widths.set(widths.map((old, i) => (i === c ? w : old)));
  }

  // ── Keyboard and clipboard ─────────────────────────────────────────────────

  protected onKeyDown(event: KeyboardEvent): void {
    if (event.target !== this.grid().nativeElement || event.isComposing) return;
    if (event.altKey) return;
    const handled = event.ctrlKey || event.metaKey ? this.shortcut(event) : this.plainKey(event);
    if (!handled) return;
    event.preventDefault();
    this.reveal(this.store.head());
  }

  private plainKey(event: KeyboardEvent): boolean {
    const { store } = this;
    const shift = event.shiftKey;
    const page = Math.max(1, Math.floor(this.viewHeight() / ROW_H) - 2);
    switch (event.key) {
      case 'ArrowUp':
        store.move(-1, 0, shift);
        return true;
      case 'ArrowDown':
        store.move(1, 0, shift);
        return true;
      case 'ArrowLeft':
        store.move(0, -1, shift);
        return true;
      case 'ArrowRight':
        store.move(0, 1, shift);
        return true;
      case 'PageUp':
        store.move(-page, 0, shift);
        return true;
      case 'PageDown':
        store.move(page, 0, shift);
        return true;
      case 'Home':
        store.select(shift ? store.head().r : store.active().r, 0, shift);
        return true;
      case 'End':
        store.select(shift ? store.head().r : store.active().r, store.usedRect().c2, shift);
        return true;
      case 'Enter':
        store.move(shift ? -1 : 1, 0);
        return true;
      case 'Delete':
      case 'Backspace':
        store.clearSelection();
        return true;
      case 'Escape':
        store.cutRect.set(null);
        store.select(store.active().r, store.active().c);
        return true;
      case 'F2':
        this.openEditor();
        return true;
    }
    if ([...event.key].length !== 1) return false;
    this.openEditor(event.key);
    return true;
  }

  /** Renders right away: the next key of a fast typist must already land in the editor. */
  private openEditor(text?: string): void {
    this.session.start('cell', text);
    this.appRef.tick();
  }

  private shortcut(event: KeyboardEvent): boolean {
    const { store } = this;
    const shift = event.shiftKey;
    switch (event.key.toLowerCase()) {
      case 'arrowup':
        store.jump(-1, 0, shift);
        return true;
      case 'arrowdown':
        store.jump(1, 0, shift);
        return true;
      case 'arrowleft':
        store.jump(0, -1, shift);
        return true;
      case 'arrowright':
        store.jump(0, 1, shift);
        return true;
      case 'home':
        store.select(0, 0, shift);
        return true;
      case 'end':
        store.select(store.usedRect().r2, store.usedRect().c2, shift);
        return true;
      case 'a':
        store.selectRect(store.usedRect());
        return true;
      case 'b':
        store.toggleBold();
        return true;
      case 'd':
        store.fill('row');
        return true;
      case 'r':
        if (shift) return false; // hard reload
        store.fill('col');
        return true;
      case 'z':
        if (shift) store.redo();
        else store.undo();
        return true;
      case 'y':
        store.redo();
        return true;
    }
    return false;
  }

  protected onCopy(event: ClipboardEvent, cut: boolean): void {
    if (this.session.edit()) return;
    event.preventDefault();
    event.clipboardData?.setData('text/plain', this.store.copy(cut));
  }

  protected onPaste(event: ClipboardEvent): void {
    if (this.session.edit()) return;
    event.preventDefault();
    const text = event.clipboardData?.getData('text/plain') ?? '';
    if (text && !this.store.paste(text)) this.notice.emit('Some cells did not fit on the sheet');
  }
}
