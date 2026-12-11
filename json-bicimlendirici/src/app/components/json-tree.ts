import { ScrollingModule, CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import { ChangeDetectionStrategy, Component, computed, effect, input, output, viewChild } from '@angular/core';
import { Row } from '../lib/tree';

export const ROW_HEIGHT = 28;

const VALUE_CLASS: Record<Row['kind'], string> = {
  string: 'text-emerald-700 dark:text-emerald-400',
  number: 'text-sky-700 dark:text-sky-400',
  boolean: 'text-violet-700 dark:text-violet-400',
  null: 'text-slate-500 italic dark:text-slate-400',
  object: 'text-slate-500 dark:text-slate-400',
  array: 'text-slate-500 dark:text-slate-400',
};

/**
 * Virtually scrolled tree. The rows are already flattened by `flatten()`, so
 * only the ~30 rows on screen exist in the DOM even for 100k-node documents.
 * Keyboard model follows the WAI-ARIA tree pattern.
 */
@Component({
  selector: 'app-json-tree',
  imports: [ScrollingModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <cdk-virtual-scroll-viewport
      [itemSize]="rowHeight"
      minBufferPx="600"
      maxBufferPx="900"
      class="h-[60vh] min-h-72 rounded-lg border border-slate-200 bg-slate-50 font-mono text-[13px] focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none dark:border-slate-800 dark:bg-slate-950"
      tabindex="0"
      role="tree"
      aria-label="JSON tree"
      [attr.aria-activedescendant]="activeId()"
      (keydown)="onKey($event)"
      data-testid="tree"
    >
      <div
        *cdkVirtualFor="let row of rows(); let i = index; trackBy: trackPath"
        role="treeitem"
        [id]="'node-' + i"
        [attr.aria-level]="row.depth + 1"
        [attr.aria-expanded]="row.kind === 'object' || row.kind === 'array' ? row.expanded : null"
        [attr.aria-selected]="row.path === active()"
        [attr.data-path]="row.path"
        class="flex h-7 cursor-pointer items-center gap-1 pr-3 whitespace-nowrap"
        [class]="row.path === active() ? activeRow : idleRow"
        [style.padding-left.px]="8 + row.depth * 16"
        (click)="select.emit(row.path)"
        (dblclick)="toggle.emit(row.path)"
      >
        @if (row.kind === 'object' || row.kind === 'array') {
          <button
            type="button"
            tabindex="-1"
            class="grid size-5 shrink-0 place-items-center rounded text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
            [attr.aria-label]="(row.expanded ? 'Collapse ' : 'Expand ') + row.path"
            (click)="toggle.emit(row.path); $event.stopPropagation()"
          >
            <span class="inline-block transition-transform" [class.rotate-90]="row.expanded">▸</span>
          </button>
        } @else {
          <span class="size-5 shrink-0"></span>
        }
        @if (row.key !== null) {
          <span
            class="shrink-0"
            [class]="typeof row.key === 'number' ? 'text-slate-400' : 'text-rose-700 dark:text-rose-300'"
            [class.match]="keyHit(row)"
            >{{ typeof row.key === 'number' ? row.key : '"' + row.key + '"' }}</span
          ><span class="text-slate-400">:</span>
        }
        <span class="truncate" [class]="valueClass[row.kind]" [class.match]="valueHit(row)">
          {{ row.preview }}
        </span>
        @if ((row.kind === 'object' || row.kind === 'array') && !row.expanded && row.size > 0) {
          <span class="text-xs text-slate-400">{{ row.size }} {{ row.kind === 'array' ? 'items' : 'keys' }}</span>
        }
      </div>
    </cdk-virtual-scroll-viewport>
  `,
})
export class JsonTree {
  readonly rows = input.required<Row[]>();
  readonly active = input<string | null>(null);
  /** Current search text, used to highlight the key and/or the value that matched. */
  readonly query = input('');
  readonly select = output<string>();
  readonly toggle = output<string>();
  /** Expand (true) or collapse (false) a specific node, used by ArrowRight / ArrowLeft. */
  readonly setOpen = output<{ path: string; open: boolean }>();

  protected readonly rowHeight = ROW_HEIGHT;
  protected readonly valueClass = VALUE_CLASS;
  protected readonly activeRow = 'bg-indigo-100 dark:bg-indigo-950';
  protected readonly idleRow = 'hover:bg-slate-100 dark:hover:bg-slate-900';
  private readonly viewport = viewChild.required(CdkVirtualScrollViewport);

  private readonly index = computed(() => {
    const map = new Map<string, number>();
    this.rows().forEach((r, i) => map.set(r.path, i));
    return map;
  });
  protected readonly activeIndex = computed(() => {
    const a = this.active();
    return a === null ? -1 : (this.index().get(a) ?? -1);
  });
  protected readonly activeId = computed(() => (this.activeIndex() >= 0 ? `node-${this.activeIndex()}` : null));

  protected keyHit(row: Row): boolean {
    const q = this.query().trim().toLowerCase();
    return row.match && row.key !== null && String(row.key).toLowerCase().includes(q);
  }

  protected valueHit(row: Row): boolean {
    if (!row.match || row.kind === 'object' || row.kind === 'array') return false;
    return !this.keyHit(row) || row.preview.toLowerCase().includes(this.query().trim().toLowerCase());
  }

  protected trackPath = (_: number, row: Row) => row.path;

  constructor() {
    // Keep the active row on screen when it changes (keyboard, search "next match", …).
    effect(() => this.reveal(this.activeIndex()));
  }

  focus(): void {
    this.viewport().elementRef.nativeElement.focus();
  }

  private reveal(i: number): void {
    if (i < 0) return;
    const vp = this.viewport();
    const top = i * ROW_HEIGHT;
    const offset = vp.measureScrollOffset();
    const size = vp.getViewportSize();
    if (top < offset) vp.scrollToOffset(top);
    else if (size > 0 && top + ROW_HEIGHT > offset + size) vp.scrollToOffset(top + ROW_HEIGHT - size);
  }

  protected onKey(e: KeyboardEvent): void {
    const rows = this.rows();
    if (!rows.length) return;
    const i = this.activeIndex();
    const row = i >= 0 ? rows[i] : undefined;
    const go = (n: number) => this.select.emit(rows[Math.max(0, Math.min(rows.length - 1, n))].path);
    const container = row && (row.kind === 'object' || row.kind === 'array');
    switch (e.key) {
      case 'ArrowDown':
        go(i + 1);
        break;
      case 'ArrowUp':
        go(i <= 0 ? 0 : i - 1);
        break;
      case 'Home':
        go(0);
        break;
      case 'End':
        go(rows.length - 1);
        break;
      case 'PageDown':
        go(i + 15);
        break;
      case 'PageUp':
        go(i - 15);
        break;
      case 'ArrowRight':
        if (!row) go(0);
        else if (container && !row.expanded && row.size > 0) this.setOpen.emit({ path: row.path, open: true });
        else if (container && row.expanded && row.size > 0) go(i + 1);
        break;
      case 'ArrowLeft':
        if (!row) go(0);
        else if (container && row.expanded) this.setOpen.emit({ path: row.path, open: false });
        else if (row.parent) this.select.emit(row.parent);
        break;
      case 'Enter':
      case ' ':
        if (row && container) this.toggle.emit(row.path);
        break;
      default:
        return;
    }
    e.preventDefault();
  }
}
