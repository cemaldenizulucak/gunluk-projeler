import { Component, computed, effect, inject, input, linkedSignal, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { formatIngredient, scaleFactor } from '../lib/quantity';
import { RecipeStore } from '../recipe.store';
import { NotFoundPage } from './not-found';

const MAX_SERVINGS = 99;

@Component({
  selector: 'app-recipe-detail',
  imports: [RouterLink, NotFoundPage],
  template: `
    @if (recipe(); as r) {
      <article class="mx-auto max-w-4xl">
        <a
          routerLink="/"
          class="text-sm text-emerald-700 hover:underline print:hidden dark:text-emerald-400"
          >← All recipes</a
        >
        <header class="mt-2 mb-5 flex flex-wrap items-start gap-3">
          <div class="mr-auto">
            <h1 class="text-2xl font-bold tracking-tight sm:text-3xl">{{ r.title }}</h1>
            @if (r.description) {
              <p class="mt-1 max-w-2xl text-slate-600 dark:text-slate-400">{{ r.description }}</p>
            }
            <p class="mt-2 flex flex-wrap gap-1 text-xs">
              <span
                class="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200"
                >{{ r.minutes }} min</span
              >
              @for (t of r.tags; track t) {
                <span class="rounded bg-slate-200 px-1.5 py-0.5 dark:bg-slate-800">{{ t }}</span>
              }
            </p>
          </div>
          <div class="flex flex-wrap gap-2 print:hidden">
            <button
              type="button"
              class="btn"
              [attr.aria-pressed]="r.favorite"
              (click)="store.toggleFavorite(r.id)"
            >
              <span [class.text-amber-500]="r.favorite">★</span>
              {{ r.favorite ? 'Favourite' : 'Add to favourites' }}
            </button>
            <a [routerLink]="['/edit', r.id]" class="btn">Edit</a>
            <button type="button" class="btn" (click)="print()">Print</button>
            <button type="button" class="btn btn-danger" (click)="remove()">Delete</button>
          </div>
        </header>

        <div class="grid gap-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <section class="card" aria-labelledby="ing-title">
            <h2 id="ing-title" class="card-title">Ingredients</h2>
            <div
              class="mb-4 flex flex-wrap items-center gap-2 print:hidden"
              role="group"
              aria-label="Servings"
            >
              <button
                type="button"
                class="btn size-9 px-0"
                (click)="setServings(servings() - 1)"
                [disabled]="servings() <= 1"
                aria-label="Fewer servings"
              >
                −
              </button>
              <label class="flex items-center gap-2 text-sm">
                <input
                  type="number"
                  min="1"
                  [max]="max"
                  class="field w-16 text-center tabular-nums"
                  [value]="servings()"
                  (change)="setServings(+$any($event.target).value)"
                  aria-label="Servings"
                />
                servings
              </label>
              <button
                type="button"
                class="btn size-9 px-0"
                (click)="setServings(servings() + 1)"
                [disabled]="servings() >= max"
                aria-label="More servings"
              >
                +
              </button>
              @if (servings() !== r.servings) {
                <button
                  type="button"
                  class="text-xs text-emerald-700 underline dark:text-emerald-400"
                  (click)="setServings(r.servings)"
                >
                  Reset to {{ r.servings }}
                </button>
              }
            </div>
            <p class="mb-2 hidden text-sm print:block">Serves {{ servings() }}</p>
            <ul class="space-y-1.5">
              @for (line of lines(); track $index) {
                <li>
                  <label class="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      class="mt-0.5 size-4 accent-emerald-600 print:hidden"
                      [checked]="ticked().has($index)"
                      (change)="tick($index)"
                    />
                    <span
                      [class.line-through]="ticked().has($index)"
                      [class.opacity-50]="ticked().has($index)"
                      >{{ line }}</span
                    >
                  </label>
                </li>
              }
            </ul>
            <button
              type="button"
              class="btn btn-primary mt-4 w-full print:hidden"
              (click)="store.addToShopping(r, servings())"
            >
              Add to shopping list
            </button>
          </section>

          <section class="card" aria-labelledby="steps-title">
            <h2 id="steps-title" class="card-title">Method</h2>
            @if (!r.steps.length) {
              <p class="text-sm text-slate-500">No steps written yet.</p>
            }
            <ol class="space-y-3">
              @for (s of r.steps; track $index) {
                <li>
                  <button
                    type="button"
                    class="flex w-full gap-3 rounded-lg p-2 text-left hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:outline-none dark:hover:bg-slate-800"
                    [attr.aria-pressed]="done().has($index)"
                    (click)="toggleStep($index)"
                  >
                    <span
                      class="grid size-7 shrink-0 place-items-center rounded-full text-sm font-semibold"
                      [class]="
                        done().has($index)
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-700'
                      "
                      >{{ done().has($index) ? '✓' : $index + 1 }}</span
                    >
                    <span [class.opacity-50]="done().has($index)">{{ s }}</span>
                  </button>
                </li>
              }
            </ol>
          </section>
        </div>
      </article>
    } @else {
      <app-not-found what="recipe" />
    }
  `,
})
export class RecipeDetailPage {
  readonly id = input.required<string>();
  protected readonly store = inject(RecipeStore);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  protected readonly max = MAX_SERVINGS;

  protected readonly recipe = computed(() => this.store.byId().get(this.id()));
  /** Starts at the recipe's own servings and resets when you open another recipe. */
  protected readonly servings = linkedSignal(() => this.recipe()?.servings ?? 1);
  protected readonly lines = computed(() => {
    const r = this.recipe();
    if (!r) return [];
    const k = scaleFactor(r.servings, this.servings());
    return r.ingredients.map((i) => formatIngredient(i, k));
  });
  protected readonly ticked = linkedSignal<string, Set<number>>({
    source: this.id,
    computation: () => new Set(),
  });
  protected readonly done = linkedSignal<string, Set<number>>({
    source: this.id,
    computation: () => new Set(),
  });
  protected readonly removed = signal(false);

  constructor() {
    effect(() => {
      const r = this.recipe();
      if (r) this.title.setTitle(`${r.title} · Recipe Box`);
    });
  }

  setServings(n: number): void {
    if (!Number.isFinite(n)) return;
    this.servings.set(Math.min(MAX_SERVINGS, Math.max(1, Math.round(n))));
  }

  tick(i: number): void {
    this.ticked.update((s) => toggle(s, i));
  }

  toggleStep(i: number): void {
    this.done.update((s) => toggle(s, i));
  }

  remove(): void {
    const r = this.recipe();
    if (!r) return;
    this.store.remove(r.id);
    void this.router.navigateByUrl('/');
  }

  print(): void {
    window.print();
  }
}

function toggle(s: Set<number>, i: number): Set<number> {
  const n = new Set(s);
  if (n.has(i)) n.delete(i);
  else n.add(i);
  return n;
}
