import {
  ApplicationRef,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { EditSession, type EditorPlace } from '../edit-session';
import { SheetStore } from '../sheet-store';
import { AssistBox } from './assist-box';

/** One text field, used both as the formula bar and as the editor on top of a cell. */
@Component({
  selector: 'app-formula-input',
  imports: [AssistBox],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <input
      #field
      type="text"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      class="block h-full w-full bg-white px-1.5 font-mono text-[13px] outline-none dark:bg-zinc-900"
      [attr.data-testid]="place() === 'bar' ? 'formula-bar' : 'cell-editor'"
      [attr.aria-label]="label()"
      role="combobox"
      aria-autocomplete="list"
      aria-controls="assist-list"
      [attr.aria-expanded]="suggesting()"
      [attr.aria-activedescendant]="suggesting() ? 'assist-' + session.picked() : null"
      [value]="text()"
      (focus)="onFocus()"
      (input)="session.type(field.value, field.selectionStart ?? field.value.length)"
      (keyup)="syncCaret()"
      (mouseup)="syncCaret()"
      (blur)="onBlur()"
      (keydown)="onKey($event)"
    />
    @if (editingHere()) {
      <app-assist-box class="absolute top-full left-0 z-40 mt-1" />
    }
  `,
})
export class FormulaInput {
  protected readonly session = inject(EditSession);
  private readonly store = inject(SheetStore);
  private readonly appRef = inject(ApplicationRef);
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  readonly place = input.required<EditorPlace>();
  readonly label = input.required<string>();
  /** The edit is over; the grid should take the keyboard back. */
  readonly done = output<void>();

  protected readonly editingHere = computed(() => this.session.edit()?.place === this.place());
  protected readonly suggesting = computed(
    () => this.editingHere() && !!this.session.assist()?.suggestions.length,
  );
  protected readonly text = computed(
    () => this.session.edit()?.text ?? this.store.raw(this.store.activeKey()),
  );

  constructor() {
    // Text can also change from outside (a clicked cell, an accepted suggestion); the caret follows.
    afterRenderEffect(() => {
      const edit = this.session.edit();
      if (!edit || edit.place !== this.place()) return;
      const el = this.field().nativeElement;
      if (document.activeElement !== el) el.focus({ preventScroll: true });
      if (el.selectionStart === el.selectionEnd && el.selectionStart !== edit.caret) {
        el.setSelectionRange(edit.caret, edit.caret);
      }
    });
  }

  protected onFocus(): void {
    if (!this.session.edit()) this.session.start(this.place());
  }

  protected syncCaret(): void {
    const el = this.field().nativeElement;
    if (this.editingHere() && el.selectionStart === el.selectionEnd)
      this.session.moveCaret(el.selectionStart ?? 0);
  }

  protected onBlur(): void {
    // Switching to another window also blurs the field; keep the half-typed formula then.
    if (this.editingHere() && document.hasFocus()) this.session.commit();
  }

  protected onKey(event: KeyboardEvent): void {
    if (this.session.onKey(event)) this.done.emit();
    else if (event.defaultPrevented) this.appRef.tick(); // an accepted suggestion, before the next key
    event.stopPropagation();
  }
}
