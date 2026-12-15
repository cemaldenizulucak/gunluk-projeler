import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatItem, listAsText, sortList } from '../lib/shopping';
import { RecipeStore } from '../recipe.store';

@Component({
  selector: 'app-shopping',
  imports: [RouterLink],
  template: `
    <div class="mx-auto max-w-2xl">
      <div class="mb-4 flex flex-wrap items-center gap-2">
        <h1 class="mr-auto text-2xl font-bold tracking-tight">Shopping list</h1>
        @if (items().length) {
          <button type="button" class="btn" (click)="copy()">
            {{ copied() ? 'Copied ✓' : 'Copy as text' }}
          </button>
          <button
            type="button"
            class="btn"
            (click)="store.clearShopping(true)"
            [disabled]="!boughtCount()"
          >
            Remove bought
          </button>
          <button type="button" class="btn btn-danger" (click)="store.clearShopping(false)">
            Clear all
          </button>
        }
      </div>

      <form class="card mb-4 flex gap-2" (submit)="$event.preventDefault(); add(extra)">
        <label class="sr-only" for="extra">Add an item</label>
        <input
          #extra
          id="extra"
          class="field flex-1"
          placeholder="Add something else, e.g. coffee"
          autocomplete="off"
        />
        <button type="submit" class="btn btn-primary">Add</button>
      </form>

      @if (!items().length) {
        <div class="card py-14 text-center">
          <p class="text-lg font-semibold">Your list is empty</p>
          <p class="mt-1 text-sm text-slate-500">
            Open a recipe, choose the servings and press “Add to shopping list”. Same ingredients
            are merged.
          </p>
          <a routerLink="/" class="btn btn-primary mt-4">Browse recipes</a>
        </div>
      } @else {
        <p class="mb-2 text-sm text-slate-600 dark:text-slate-400" aria-live="polite">
          {{ items().length - boughtCount() }} to buy · {{ boughtCount() }} in the basket
        </p>
        <ul class="card divide-y divide-slate-100 p-0 sm:p-0 dark:divide-slate-800">
          @for (i of items(); track i.key) {
            <li class="flex items-center gap-3 px-4 py-2.5">
              <input
                type="checkbox"
                [id]="'item-' + $index"
                class="size-5 accent-emerald-600"
                [checked]="i.checked"
                (change)="store.toggleItem(i.key)"
              />
              <label
                [for]="'item-' + $index"
                class="flex-1 cursor-pointer"
                [class.line-through]="i.checked"
                [class.opacity-50]="i.checked"
              >
                <span class="font-medium">{{ label(i) }}</span>
                @if (i.sources.length) {
                  <span class="block text-xs text-slate-500">for {{ i.sources.join(', ') }}</span>
                }
              </label>
              <button
                type="button"
                class="btn px-2"
                (click)="store.removeItem(i.key)"
                [attr.aria-label]="'Remove ' + i.name"
              >
                ×
              </button>
            </li>
          }
        </ul>
      }
    </div>
  `,
})
export class ShoppingPage {
  protected readonly store = inject(RecipeStore);
  protected readonly items = computed(() => sortList(this.store.shopping()));
  protected readonly boughtCount = computed(
    () => this.store.shopping().filter((i) => i.checked).length,
  );
  protected readonly copied = signal(false);
  protected readonly label = formatItem;

  add(box: HTMLInputElement): void {
    this.store.addCustomItem(box.value);
    box.value = '';
    box.focus();
  }

  async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(listAsText(this.store.shopping()));
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      this.store.showToast({
        message: 'Your browser did not allow copying. Select the list and copy it by hand.',
      });
    }
  }
}
