import { Component, inject, signal } from '@angular/core';
import { RecipeStore } from '../recipe.store';

/** Download all recipes as JSON, or bring a backup back (merge or replace). */
@Component({
  selector: 'app-backup-panel',
  template: `
    <section class="card space-y-3">
      <h2 class="card-title mb-0">Backup</h2>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn" (click)="download()" [disabled]="!store.recipes().length">
          Export JSON
        </button>
        <label class="btn cursor-pointer focus-within:ring-2 focus-within:ring-emerald-500">
          Import…
          <input
            type="file"
            accept="application/json,.json"
            class="sr-only"
            (change)="pick($event)"
          />
        </label>
      </div>
      <label class="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          class="size-4 accent-emerald-600"
          [checked]="replace()"
          (change)="replace.set(!replace())"
        />
        Replace all recipes on import
      </label>
      @if (message(); as m) {
        <p class="text-sm" [class.text-rose-600]="m.bad" role="status">{{ m.text }}</p>
      }
    </section>
  `,
})
export class BackupPanel {
  protected readonly store = inject(RecipeStore);
  protected readonly replace = signal(false);
  protected readonly message = signal<{ text: string; bad: boolean } | null>(null);

  download(): void {
    const blob = new Blob([this.store.exportBackup()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `recipe-box-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async pick(e: Event): Promise<void> {
    const el = e.target as HTMLInputElement;
    const file = el.files?.[0];
    el.value = '';
    if (!file) return;
    this.importText(await file.text());
  }

  importText(text: string): void {
    const r = this.store.importBackup(text, this.replace() ? 'replace' : 'merge');
    if (!r.recipes.length) {
      this.message.set({ text: r.errors[0] ?? 'Nothing to import.', bad: true });
      return;
    }
    const skipped = r.errors.length ? ` Skipped ${r.errors.length}: ${r.errors.join('; ')}.` : '';
    this.message.set({ text: `Imported ${r.recipes.length} recipes.${skipped}`, bad: false });
  }
}
