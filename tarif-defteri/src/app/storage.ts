import { InjectionToken } from '@angular/core';
import { Recipe, ShoppingItem } from './lib/types';

/** Where recipes and the shopping list live. IndexedDB in the browser, memory in tests. */
export interface RecipeStorage {
  readonly kind: 'indexeddb' | 'memory';
  /** null on the very first visit (nothing stored yet), so the app can seed sample recipes. */
  loadRecipes(): Promise<Recipe[] | null>;
  putRecipe(r: Recipe): Promise<void>;
  deleteRecipe(id: string): Promise<void>;
  replaceRecipes(all: Recipe[]): Promise<void>;
  loadShopping(): Promise<ShoppingItem[]>;
  saveShopping(list: ShoppingItem[]): Promise<void>;
}

const DB_NAME = 'tarif-defteri';
const RECIPES = 'recipes';
const META = 'meta';

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((ok, fail) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((ok, fail) => {
    tx.oncomplete = () => ok();
    tx.onerror = () => fail(tx.error);
    tx.onabort = () => fail(tx.error);
  });
}

/** A small promise wrapper around IndexedDB: one store keyed by recipe id, one key/value store. */
export class IndexedDbStorage implements RecipeStorage {
  readonly kind = 'indexeddb' as const;
  private db: Promise<IDBDatabase>;

  constructor(factory: IDBFactory) {
    this.db = new Promise((ok, fail) => {
      const open = factory.open(DB_NAME, 1);
      open.onupgradeneeded = () => {
        open.result.createObjectStore(RECIPES, { keyPath: 'id' });
        open.result.createObjectStore(META);
      };
      open.onsuccess = () => ok(open.result);
      open.onerror = () => fail(open.error);
      open.onblocked = () => fail(new Error('Database is blocked by another tab.'));
    });
  }

  async loadRecipes(): Promise<Recipe[] | null> {
    const db = await this.db;
    const tx = db.transaction([RECIPES, META], 'readonly');
    const [all, seeded] = await Promise.all([
      req(tx.objectStore(RECIPES).getAll() as IDBRequest<Recipe[]>),
      req(tx.objectStore(META).get('seeded')),
    ]);
    return all.length || seeded ? all : null;
  }

  async putRecipe(r: Recipe): Promise<void> {
    const tx = (await this.db).transaction([RECIPES, META], 'readwrite');
    tx.objectStore(RECIPES).put(r);
    tx.objectStore(META).put(true, 'seeded');
    return done(tx);
  }

  async deleteRecipe(id: string): Promise<void> {
    const tx = (await this.db).transaction(RECIPES, 'readwrite');
    tx.objectStore(RECIPES).delete(id);
    return done(tx);
  }

  async replaceRecipes(all: Recipe[]): Promise<void> {
    const tx = (await this.db).transaction([RECIPES, META], 'readwrite');
    const store = tx.objectStore(RECIPES);
    store.clear();
    for (const r of all) store.put(r);
    tx.objectStore(META).put(true, 'seeded');
    return done(tx);
  }

  async loadShopping(): Promise<ShoppingItem[]> {
    const tx = (await this.db).transaction(META, 'readonly');
    return ((await req(tx.objectStore(META).get('shopping'))) as ShoppingItem[] | undefined) ?? [];
  }

  async saveShopping(list: ShoppingItem[]): Promise<void> {
    const tx = (await this.db).transaction(META, 'readwrite');
    tx.objectStore(META).put(list, 'shopping');
    return done(tx);
  }
}

/** Same contract, kept in memory. Used in tests and when IndexedDB is unavailable (old private modes). */
export class MemoryStorage implements RecipeStorage {
  readonly kind = 'memory' as const;
  private recipes: Map<string, Recipe> | null = null;
  private shopping: ShoppingItem[] = [];

  constructor(initial?: Recipe[]) {
    if (initial) this.recipes = new Map(initial.map((r) => [r.id, structuredClone(r)]));
  }

  async loadRecipes() {
    return this.recipes ? [...this.recipes.values()].map((r) => structuredClone(r)) : null;
  }
  async putRecipe(r: Recipe) {
    (this.recipes ??= new Map()).set(r.id, structuredClone(r));
  }
  async deleteRecipe(id: string) {
    this.recipes?.delete(id);
  }
  async replaceRecipes(all: Recipe[]) {
    this.recipes = new Map(all.map((r) => [r.id, structuredClone(r)]));
  }
  async loadShopping() {
    return structuredClone(this.shopping);
  }
  async saveShopping(list: ShoppingItem[]) {
    this.shopping = structuredClone(list);
  }
}

export const RECIPE_STORAGE = new InjectionToken<RecipeStorage>('RecipeStorage', {
  providedIn: 'root',
  factory: () =>
    typeof indexedDB !== 'undefined' ? new IndexedDbStorage(indexedDB) : new MemoryStorage(),
});
