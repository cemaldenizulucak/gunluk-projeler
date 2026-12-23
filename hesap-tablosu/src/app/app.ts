import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormulaInput } from './components/formula-input';
import { Grid } from './components/grid';
import { Inspector } from './components/inspector';
import { EditSession } from './edit-session';
import { cellName, inSheet, parseRef, rectName, rectOf, type Rect } from './engine/address';
import { detectSeparator, parseTable } from './engine/csv';
import { numberText } from './engine/values';
import type { Align, NumberStyle } from './engine/format';
import { FUNCTIONS } from './engine/functions';
import type { Axis } from './engine/rewrite';
import { TEMPLATES } from './engine/templates';
import { SheetStore } from './sheet-store';
import { saveTheme } from './storage';

const MAX_FILE = 2_000_000;

@Component({
  selector: 'app-root',
  imports: [Grid, FormulaInput, Inspector],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-dvh flex-col lg:h-dvh' },
})
export class App {
  protected readonly store = inject(SheetStore);
  protected readonly session = inject(EditSession);
  private readonly grid = viewChild.required(Grid);
  private readonly help = viewChild.required<ElementRef<HTMLDialogElement>>('help');

  protected readonly TEMPLATES = TEMPLATES;
  protected readonly FUNCTION_LIST = Object.entries(FUNCTIONS).map(([name, { args, help }]) => ({
    name,
    args,
    help,
  }));
  protected readonly ALIGNS: Align[] = ['left', 'center', 'right'];
  protected readonly SHORTCUTS = [
    ['Type', 'replace the cell'],
    ['F2 or double-click', 'edit the cell'],
    ['Enter / Tab', 'save and move down / right'],
    ['Esc', 'cancel the edit'],
    ['Shift + arrows', 'select more cells'],
    ['Ctrl + arrows', 'jump to the edge of the data'],
    ['Ctrl + C / X / V', 'copy, cut, paste (also to and from other spreadsheets)'],
    ['Ctrl + D / R', 'fill down / right'],
    ['Ctrl + Z / Y', 'undo / redo'],
    ['Ctrl + B', 'bold'],
    ['Delete', 'clear the selection'],
  ];

  protected readonly dark = signal(document.documentElement.classList.contains('dark'));
  protected readonly toast = signal('');
  protected readonly place = computed(() =>
    this.session.edit()
      ? cellName(this.store.active().r, this.store.active().c)
      : rectName(this.store.selection()),
  );
  protected readonly summary = computed(() => {
    const { count, numbers, sum, average } = this.store.summary();
    if (numbers < 2) return count > 1 ? `Count ${count}` : '';
    const short = (n: number): string => numberText(Number(n.toFixed(4)));
    return `Sum ${short(sum)} · Average ${short(average)} · Count ${count}`;
  });

  constructor() {
    effect(() => document.documentElement.classList.toggle('dark', this.dark()));
  }

  protected toggleTheme(): void {
    this.dark.update((d) => !d);
    saveTheme(this.dark() ? 'dark' : 'light');
  }

  /** Runs a toolbar action, then gives the keyboard back to the grid. */
  protected act(action: () => void): void {
    this.session.commit();
    action();
    this.grid().focus();
  }

  protected setStyle(value: string): void {
    this.act(() => this.store.setStyle(value as NumberStyle));
  }

  protected setAlign(align: Align): void {
    this.act(() =>
      this.store.patchFormat({
        align: this.store.activeFormat().align === align ? undefined : align,
      }),
    );
  }

  protected insert(axis: Axis): void {
    this.act(() => {
      if (!this.store.insertLines(axis)) this.notify('No room: that would push data off the sheet');
    });
  }

  protected loadTemplate(select: HTMLSelectElement): void {
    const template = TEMPLATES.find((t) => t.id === select.value);
    select.value = '';
    if (!template) return;
    this.act(() => this.store.replaceWith(template.build()));
    this.notify(`Opened "${template.name}". Undo brings the old sheet back.`);
  }

  protected goTo(rect: Rect): void {
    this.act(() => this.store.selectRect(rect));
  }

  /** Name box: type B12 or A1:C5 and press Enter. */
  protected jumpTo(field: HTMLInputElement): void {
    const [a, b, ...rest] = field.value.trim().split(':').map(parseRef);
    const end = b === undefined ? a : b;
    if (!a || !end || rest.length || !inSheet(a.r, a.c) || !inSheet(end.r, end.c)) {
      this.notify(`"${field.value}" is not a cell. Try B12 or A1:C5.`);
      field.value = this.place();
      return;
    }
    this.goTo(rectOf(a.r, a.c, end.r, end.c));
  }

  protected async importFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > MAX_FILE) {
      this.notify('That file is over 2 MB, which is more than this sheet can hold');
      return;
    }
    const text = await file.text();
    const rows = parseTable(text, detectSeparator(text));
    if (!rows.some((row) => row.some((cell) => cell !== ''))) {
      this.notify(`${file.name} has no data`);
      return;
    }
    let fits = true;
    this.act(() => (fits = this.store.importRows(rows)));
    this.notify(
      fits
        ? `Imported ${file.name}`
        : `Imported ${file.name}, but only 200 rows and 26 columns fit`,
    );
  }

  protected exportFile(formulas: boolean): void {
    this.session.commit();
    // The byte order mark makes Excel read the file as UTF-8.
    const blob = new Blob(['\uFEFF' + this.store.exportCsv(formulas)], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = formulas ? 'cellgraph-formulas.csv' : 'cellgraph.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url));
  }

  protected openHelp(): void {
    this.session.commit();
    this.help().nativeElement.showModal();
  }

  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  protected notify(message: string): void {
    this.toast.set(message);
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(''), 4000);
  }
}
