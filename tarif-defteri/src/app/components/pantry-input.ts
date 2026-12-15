import { Component, model } from '@angular/core';

/** Chip input for "what's in my kitchen". Enter or comma adds, Backspace on empty removes the last chip. */
@Component({
  selector: 'app-pantry-input',
  template: `
    <label class="block" for="pantry">
      <span class="card-title mb-1 block">What's in my kitchen?</span>
    </label>
    <div
      class="field flex min-h-10 w-full flex-wrap items-center gap-1 focus-within:ring-2 focus-within:ring-emerald-500"
      (click)="box.focus()"
    >
      @for (item of items(); track item) {
        <span class="chip chip-on inline-flex items-center gap-1">
          {{ item }}
          <button
            type="button"
            class="leading-none"
            [attr.aria-label]="'Remove ' + item"
            (click)="remove(item); $event.stopPropagation()"
          >
            ×
          </button>
        </span>
      }
      <input
        #box
        id="pantry"
        class="min-w-24 flex-1 bg-transparent outline-none"
        placeholder="e.g. egg, spinach"
        aria-describedby="pantry-hint"
        (keydown)="onKey($event, box)"
        (blur)="commit(box)"
      />
    </div>
    <p id="pantry-hint" class="mt-1 text-xs text-slate-500">
      Press Enter after each ingredient. Recipes you can cook come first.
    </p>
  `,
})
export class PantryInput {
  /**
   * model() updates its own value right away, so two quick Enters in a row each see the latest
   * list (with input + output the second one could overwrite the first before the parent re-rendered).
   */
  readonly items = model<string[]>([]);

  onKey(e: KeyboardEvent, box: HTMLInputElement): void {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      this.commit(box);
    } else if (e.key === 'Backspace' && !box.value && this.items().length) {
      this.items.set(this.items().slice(0, -1));
    }
  }

  commit(box: HTMLInputElement): void {
    const parts = box.value
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s && !this.items().includes(s));
    box.value = '';
    if (parts.length) this.items.set([...this.items(), ...new Set(parts)]);
  }

  remove(item: string): void {
    this.items.set(this.items().filter((i) => i !== item));
  }
}
