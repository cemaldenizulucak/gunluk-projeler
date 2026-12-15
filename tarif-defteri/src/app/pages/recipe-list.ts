import { Component, ElementRef, computed, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BackupPanel } from '../components/backup-panel';
import { PantryInput } from '../components/pantry-input';
import { SearchOptions, SortBy, searchRecipes } from '../lib/search';
import { RecipeStore } from '../recipe.store';

const TIME_LIMITS = [15, 30, 45, 60];

@Component({
  selector: 'app-recipe-list',
  imports: [RouterLink, PantryInput, BackupPanel],
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    <h1 class="sr-only">Recipes</h1>
    <div class="grid gap-6 lg:grid-cols-[18rem_1fr]">
      <aside class="space-y-4" aria-label="Filters">
        <section class="card space-y-3">
          <label class="block">
            <span class="card-title mb-1 block">Search</span>
            <input
              #search
              type="search"
              class="field w-full"
              placeholder="Title, tag or ingredient"
              [value]="f().text"
              (input)="patch({ text: search.value })"
              aria-keyshortcuts="/"
            />
          </label>
          <app-pantry-input [items]="f().have" (itemsChange)="setHave($event)" />
        </section>

        <section class="card space-y-3">
          <h2 class="card-title mb-0">Filter</h2>
          <div class="flex flex-wrap gap-1.5" role="group" aria-label="Tags">
            @for (t of store.tags(); track t.tag) {
              <button
                type="button"
                class="chip"
                [class.chip-on]="f().tag === t.tag"
                [attr.aria-pressed]="f().tag === t.tag"
                (click)="patch({ tag: f().tag === t.tag ? null : t.tag })"
              >
                {{ t.tag }} <span class="opacity-60">{{ t.count }}</span>
              </button>
            }
          </div>
          <label class="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              class="size-4 accent-emerald-600"
              [checked]="f().favoritesOnly"
              (change)="patch({ favoritesOnly: !f().favoritesOnly })"
            />
            Favourites only
          </label>
          <label class="block text-sm">
            <span class="mb-1 block text-slate-600 dark:text-slate-400">Ready in</span>
            <select
              class="field w-full"
              [value]="f().maxMinutes ?? ''"
              (change)="setTime($any($event.target).value)"
            >
              <option value="">Any time</option>
              @for (m of timeLimits; track m) {
                <option [value]="m">{{ m }} min or less</option>
              }
            </select>
          </label>
          @if (filtered()) {
            <button type="button" class="btn w-full" (click)="reset()">Clear all filters</button>
          }
        </section>

        <app-backup-panel />
      </aside>

      <section aria-labelledby="results-title">
        <div class="mb-3 flex flex-wrap items-center gap-2">
          <h2
            id="results-title"
            class="mr-auto text-sm text-slate-600 dark:text-slate-400"
            aria-live="polite"
          >
            {{ hits().length }} of {{ store.recipes().length }} recipes
            @if (f().have.length) {
              <span>· best match first</span>
            }
          </h2>
          <label class="flex items-center gap-2 text-sm">
            Sort
            <select
              class="field"
              [value]="sort()"
              (change)="patch({ sort: $any($event.target).value })"
            >
              @if (f().have.length) {
                <option value="match">Best match</option>
              }
              <option value="recent">Recently edited</option>
              <option value="title">A–Z</option>
              <option value="time">Quickest</option>
            </select>
          </label>
        </div>

        @if (!store.recipes().length) {
          <div class="card py-14 text-center">
            <p class="text-lg font-semibold">Your recipe box is empty</p>
            <p class="mt-1 text-sm text-slate-500">
              Add your first recipe or import a backup file.
            </p>
            <a routerLink="/new" class="btn btn-primary mt-4">+ New recipe</a>
          </div>
        } @else if (!hits().length) {
          <div class="card py-14 text-center">
            <p class="text-lg font-semibold">No recipe matches</p>
            <p class="mt-1 text-sm text-slate-500">Try fewer ingredients or another tag.</p>
            <button type="button" class="btn mt-4" (click)="reset()">Clear all filters</button>
          </div>
        } @else {
          <ul class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            @for (h of hits(); track h.recipe.id) {
              <li
                class="card flex flex-col gap-2 transition hover:border-emerald-400 focus-within:border-emerald-500"
              >
                <div class="flex items-start gap-2">
                  <a
                    [routerLink]="['/recipe', h.recipe.id]"
                    class="mr-auto font-semibold hover:underline"
                    >{{ h.recipe.title }}</a
                  >
                  <button
                    type="button"
                    class="text-lg leading-none"
                    [class.text-amber-500]="h.recipe.favorite"
                    [class.text-slate-300]="!h.recipe.favorite"
                    [attr.aria-pressed]="h.recipe.favorite"
                    [attr.aria-label]="'Favourite ' + h.recipe.title"
                    (click)="store.toggleFavorite(h.recipe.id)"
                  >
                    ★
                  </button>
                </div>
                <p class="line-clamp-2 text-sm text-slate-600 dark:text-slate-400">
                  {{ h.recipe.description }}
                </p>
                <p class="text-xs text-slate-500">
                  {{ h.recipe.minutes }} min · serves {{ h.recipe.servings }} ·
                  {{ h.recipe.ingredients.length }} ingredients
                </p>
                @if (f().have.length) {
                  <div>
                    <div
                      class="h-1.5 overflow-hidden rounded bg-slate-200 dark:bg-slate-700"
                      aria-hidden="true"
                    >
                      <div class="h-full bg-emerald-500" [style.width.%]="h.coverage * 100"></div>
                    </div>
                    <p class="mt-1 text-xs">
                      @if (h.missing.length) {
                        <span class="text-slate-600 dark:text-slate-400"
                          >Missing {{ h.missing.length }}: {{ h.missing.join(', ') }}</span
                        >
                      } @else {
                        <span class="font-semibold text-emerald-700 dark:text-emerald-400"
                          >You have everything</span
                        >
                      }
                    </p>
                  </div>
                }
                <div class="mt-auto flex flex-wrap gap-1">
                  @for (t of h.recipe.tags; track t) {
                    <span class="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-800">{{
                      t
                    }}</span>
                  }
                </div>
              </li>
            }
          </ul>
        }
      </section>
    </div>
  `,
})
export class RecipeListPage {
  protected readonly store = inject(RecipeStore);
  protected readonly f = this.store.filters;
  protected readonly timeLimits = TIME_LIMITS;
  private readonly search = viewChild.required<ElementRef<HTMLInputElement>>('search');

  protected readonly hits = computed(() => searchRecipes(this.store.recipes(), this.f()));
  protected readonly sort = computed<SortBy>(() =>
    this.f().sort === 'match' && !this.f().have.length ? 'recent' : this.f().sort,
  );
  protected readonly filtered = computed(() => {
    const f = this.f();
    return !!(f.text || f.have.length || f.tag || f.favoritesOnly || f.maxMinutes !== null);
  });

  patch(p: Partial<SearchOptions>): void {
    this.f.update((f) => ({ ...f, ...p }));
  }

  setHave(have: string[]): void {
    // Adding the first pantry item switches to "best match", removing the last one switches back.
    const f = this.f();
    const sort: SortBy =
      have.length && !f.have.length
        ? 'match'
        : !have.length && f.sort === 'match'
          ? 'recent'
          : f.sort;
    this.patch({ have, sort });
  }

  setTime(v: string): void {
    this.patch({ maxMinutes: v ? Number(v) : null });
  }

  reset(): void {
    this.f.set({
      text: '',
      have: [],
      tag: null,
      favoritesOnly: false,
      maxMinutes: null,
      sort: 'recent',
    });
  }

  onKey(e: KeyboardEvent): void {
    const t = e.target as HTMLElement | null;
    const typing =
      t &&
      (t.tagName === 'INPUT' ||
        t.tagName === 'TEXTAREA' ||
        t.tagName === 'SELECT' ||
        t.isContentEditable);
    if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      this.search().nativeElement.focus();
    }
  }
}
