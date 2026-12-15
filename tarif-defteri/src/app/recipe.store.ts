import { Injectable, computed, inject, signal } from '@angular/core';
import { seedRecipes } from './lib/seed';
import { addToList } from './lib/shopping';
import { EMPTY_SEARCH, SearchOptions, tagCounts } from './lib/search';
import { scaleFactor } from './lib/quantity';
import { Recipe, RecipeDraft, ShoppingItem } from './lib/types';
import { ImportResult, makeBackup, parseBackup } from './lib/validate';
import { MemoryStorage, RECIPE_STORAGE, RecipeStorage } from './storage';

export interface Toast {
  message: string;
  undo?: () => void;
}

/**
 * The single source of truth. State lives in signals; every change is written through to storage
 * (IndexedDB) in the background, so the UI never waits on the database.
 */
@Injectable({ providedIn: 'root' })
export class RecipeStore {
  private storage: RecipeStorage = inject(RECIPE_STORAGE);

  readonly recipes = signal<Recipe[]>([]);
  readonly shopping = signal<ShoppingItem[]>([]);
  readonly status = signal<'loading' | 'ready'>('loading');
  /** Shown as a banner when data cannot be saved (IndexedDB blocked or full). */
  readonly warning = signal<string | null>(null);
  readonly toast = signal<Toast | null>(null);
  /** List filters live here, not in the page, so they survive opening a recipe and coming back. */
  readonly filters = signal<SearchOptions>(EMPTY_SEARCH);

  readonly byId = computed(() => new Map(this.recipes().map((r) => [r.id, r])));
  readonly tags = computed(() => tagCounts(this.recipes()));
  readonly toBuy = computed(() => this.shopping().filter((i) => !i.checked).length);

  readonly ready: Promise<void>;
  private toastTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.ready = this.load();
  }

  private async load(): Promise<void> {
    try {
      const stored = await this.storage.loadRecipes();
      if (stored === null) {
        const seed = seedRecipes();
        this.recipes.set(seed);
        await this.storage.replaceRecipes(seed);
      } else {
        this.recipes.set(stored);
      }
      this.shopping.set(await this.storage.loadShopping());
    } catch {
      this.storage = new MemoryStorage();
      if (!this.recipes().length) this.recipes.set(seedRecipes());
      this.warning.set(
        'Your browser blocked local storage, so changes will be lost when you close this tab.',
      );
    }
    this.status.set('ready');
  }

  private persist(job: Promise<void>): void {
    job.catch(() =>
      this.warning.set('Could not save the last change. Your browser storage may be full.'),
    );
  }

  showToast(t: Toast): void {
    clearTimeout(this.toastTimer);
    this.toast.set(t);
    this.toastTimer = setTimeout(() => this.toast.set(null), 6000);
  }

  // ---- recipes ----

  save(draft: RecipeDraft, id?: string): Recipe {
    const now = Date.now();
    const old = id ? this.byId().get(id) : undefined;
    const recipe: Recipe = {
      ...draft,
      id: old?.id ?? crypto.randomUUID(),
      favorite: old?.favorite ?? false,
      createdAt: old?.createdAt ?? now,
      updatedAt: now,
    };
    this.recipes.update((list) =>
      old ? list.map((r) => (r.id === old.id ? recipe : r)) : [recipe, ...list],
    );
    this.persist(this.storage.putRecipe(recipe));
    return recipe;
  }

  toggleFavorite(id: string): void {
    const r = this.byId().get(id);
    if (!r) return;
    const next = { ...r, favorite: !r.favorite };
    this.recipes.update((list) => list.map((x) => (x.id === id ? next : x)));
    this.persist(this.storage.putRecipe(next));
  }

  remove(id: string): void {
    const r = this.byId().get(id);
    if (!r) return;
    this.recipes.update((list) => list.filter((x) => x.id !== id));
    this.persist(this.storage.deleteRecipe(id));
    this.showToast({
      message: `Deleted “${r.title}”.`,
      undo: () => {
        this.recipes.update((list) => [r, ...list]);
        this.persist(this.storage.putRecipe(r));
        this.toast.set(null);
      },
    });
  }

  exportBackup(): string {
    return makeBackup(this.recipes());
  }

  /** merge: imported recipes replace ones with the same id, others are kept. replace: start over. */
  importBackup(text: string, mode: 'merge' | 'replace'): ImportResult {
    const result = parseBackup(text);
    if (!result.recipes.length) return result;
    const incoming = new Map(result.recipes.map((r) => [r.id, r]));
    const next =
      mode === 'replace'
        ? result.recipes
        : [...result.recipes, ...this.recipes().filter((r) => !incoming.has(r.id))];
    this.recipes.set(next);
    this.persist(this.storage.replaceRecipes(next));
    return result;
  }

  // ---- shopping list ----

  addToShopping(recipe: Recipe, servings: number): void {
    const factor = scaleFactor(recipe.servings, servings);
    this.setShopping(addToList(this.shopping(), recipe.ingredients, factor, recipe.title));
    this.showToast({
      message: `Added ${recipe.ingredients.length} ingredients for ${servings} servings.`,
    });
  }

  toggleItem(key: string): void {
    this.setShopping(
      this.shopping().map((i) => (i.key === key ? { ...i, checked: !i.checked } : i)),
    );
  }

  removeItem(key: string): void {
    this.setShopping(this.shopping().filter((i) => i.key !== key));
  }

  addCustomItem(name: string): void {
    const n = name.trim();
    if (!n) return;
    const key = `custom|${n.toLowerCase()}`;
    if (this.shopping().some((i) => i.key === key)) return;
    this.setShopping([
      ...this.shopping(),
      { key, name: n, amount: null, unit: '', checked: false, sources: [] },
    ]);
  }

  clearShopping(onlyChecked: boolean): void {
    const before = this.shopping();
    const after = onlyChecked ? before.filter((i) => !i.checked) : [];
    if (after.length === before.length) return;
    this.setShopping(after);
    this.showToast({
      message: onlyChecked
        ? `Removed ${before.length - after.length} bought items.`
        : 'Cleared the list.',
      undo: () => {
        this.setShopping(before);
        this.toast.set(null);
      },
    });
  }

  private setShopping(list: ShoppingItem[]): void {
    this.shopping.set(list);
    this.persist(this.storage.saveShopping(list));
  }
}
