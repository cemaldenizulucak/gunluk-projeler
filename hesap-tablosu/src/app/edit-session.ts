import { Injectable, computed, inject, signal } from '@angular/core';
import { cellName, rectName, rectOf } from './engine/address';
import { assist, canPoint, formulaParts } from './engine/assist';
import { SheetStore, type Pos } from './sheet-store';

export type EditorPlace = 'cell' | 'bar';

interface Edit {
  key: number;
  place: EditorPlace;
  text: string;
  caret: number;
  /** Started by typing over the cell: arrow keys then finish the edit, as in other spreadsheets. */
  quick: boolean;
  /** The reference being picked with the mouse, so that dragging can replace it. */
  point: { from: number; to: number; start: Pos } | null;
}

/** The edit in progress, shared by the formula bar and the editor inside the grid. */
@Injectable({ providedIn: 'root' })
export class EditSession {
  private readonly store = inject(SheetStore);

  readonly edit = signal<Edit | null>(null);
  readonly picked = signal(0);

  readonly assist = computed(() => {
    const e = this.edit();
    return e ? assist(e.text, e.caret) : null;
  });

  /** The formula to explain in colour: the one being typed, or the one in the selected cell. */
  readonly parts = computed(() =>
    formulaParts(this.edit()?.text ?? this.store.raw(this.store.activeKey())),
  );

  start(place: EditorPlace, text?: string): void {
    const key = this.store.activeKey();
    const value = text ?? this.store.raw(key);
    this.picked.set(0);
    this.edit.set({
      key,
      place,
      text: value,
      caret: value.length,
      quick: text !== undefined,
      point: null,
    });
  }

  type(text: string, caret: number): void {
    this.picked.set(0);
    this.edit.update((e) => e && { ...e, text, caret, point: null });
  }

  moveCaret(caret: number): void {
    const e = this.edit();
    if (e && e.caret !== caret) this.edit.set({ ...e, caret, point: null });
  }

  cancel(): void {
    this.edit.set(null);
  }

  commit(): void {
    const e = this.edit();
    if (!e) return;
    this.edit.set(null);
    this.store.setCell(e.key, closeBrackets(e.text));
  }

  /** Writes the clicked cell into the formula. False when the click should end the edit instead. */
  pointAt(pos: Pos, extend = false): boolean {
    const e = this.edit();
    if (!e) return false;
    if (extend && !e.point) return false;
    if (!e.point && !canPoint(e.text, e.caret)) return false;
    const from = e.point?.from ?? e.caret;
    const to = e.point?.to ?? e.caret;
    const start = extend && e.point ? e.point.start : pos;
    const ref = extend ? rectName(rectOf(start.r, start.c, pos.r, pos.c)) : cellName(pos.r, pos.c);
    const caret = from + ref.length;
    this.edit.set({
      ...e,
      text: e.text.slice(0, from) + ref + e.text.slice(to),
      caret,
      point: { from, to: caret, start },
    });
    return true;
  }

  accept(name: string): void {
    const e = this.edit();
    const from = this.assist()?.from;
    if (!e || from === undefined) return;
    const rest = e.text.slice(e.caret).replace(/^\(/, '');
    const text = `${e.text.slice(0, from)}${name}(${rest}`;
    this.edit.set({ ...e, text, caret: from + name.length + 1, point: null });
  }

  /** Keys shared by both editors. True when the edit is over and the grid should take focus back. */
  onKey(event: KeyboardEvent): boolean {
    const e = this.edit();
    if (!e || event.isComposing) return false;
    const suggestions = this.assist()?.suggestions ?? [];
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (suggestions.length && step) {
      event.preventDefault();
      this.picked.update((i) => (i + step + suggestions.length) % suggestions.length);
      return false;
    }
    if (suggestions.length && event.key === 'Tab' && !event.shiftKey) {
      event.preventDefault();
      this.accept(suggestions[this.picked()].name);
      return false;
    }
    const arrows: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    let move: [number, number] | undefined;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.cancel();
      return true;
    }
    if (event.key === 'Enter') move = [event.shiftKey ? -1 : 1, 0];
    else if (event.key === 'Tab') move = [0, event.shiftKey ? -1 : 1];
    else if (e.quick && !e.text.startsWith('=')) move = arrows[event.key];
    if (!move) return false;
    event.preventDefault();
    this.commit();
    this.store.move(...move);
    return true;
  }
}

/** =SUM(A1:A3 becomes =SUM(A1:A3), the way people expect Enter to behave. */
export function closeBrackets(text: string): string {
  if (!text.startsWith('=')) return text;
  const outside = text.replace(/"(?:[^"]|"")*"/g, '');
  if (outside.includes('"')) return text;
  const missing = outside.split('(').length - outside.split(')').length;
  return missing > 0 ? text + ')'.repeat(missing) : text;
}
