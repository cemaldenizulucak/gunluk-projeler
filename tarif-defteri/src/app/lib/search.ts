import { ingredientKey } from './quantity';
import { Recipe } from './types';

export type SortBy = 'match' | 'title' | 'time' | 'recent';

export interface SearchOptions {
  /** Free text: matches title, description, tags and ingredient names. Every word must match. */
  text: string;
  /** "What's in my kitchen": ingredients the cook already has. */
  have: string[];
  tag: string | null;
  favoritesOnly: boolean;
  maxMinutes: number | null;
  sort: SortBy;
}

export interface SearchHit {
  recipe: Recipe;
  /** Ingredient names from `have` that the recipe uses. */
  matched: string[];
  /** Recipe ingredients the cook still needs (only filled when `have` is not empty). */
  missing: string[];
  /** matched / total ingredients, 0..1. 1 when `have` is empty. */
  coverage: number;
}

export const EMPTY_SEARCH: SearchOptions = {
  text: '',
  have: [],
  tag: null,
  favoritesOnly: false,
  maxMinutes: null,
  sort: 'recent',
};

/** "Pantry" items like salt or water should never count as missing. */
const STAPLES = new Set(['salt', 'pepper', 'black pepper', 'water', 'olive oil', 'oil']);

function haystack(r: Recipe): string {
  return [r.title, r.description, ...r.tags, ...r.ingredients.map((i) => i.name)]
    .join(' ')
    .toLowerCase();
}

function uses(recipeKey: string, haveKey: string): boolean {
  // Whole words only, so "egg" matches "large egg" but not "eggplant".
  return ` ${recipeKey} `.includes(` ${haveKey} `);
}

export function searchRecipes(recipes: readonly Recipe[], opts: SearchOptions): SearchHit[] {
  const words = opts.text.toLowerCase().split(/\s+/).filter(Boolean);
  const have = [...new Set(opts.have.map(ingredientKey).filter(Boolean))];
  const hits: SearchHit[] = [];

  for (const r of recipes) {
    if (opts.favoritesOnly && !r.favorite) continue;
    if (opts.tag && !r.tags.includes(opts.tag)) continue;
    if (opts.maxMinutes !== null && r.minutes > opts.maxMinutes) continue;
    if (words.length) {
      const h = haystack(r);
      if (!words.every((w) => h.includes(w))) continue;
    }

    if (!have.length) {
      hits.push({ recipe: r, matched: [], missing: [], coverage: 1 });
      continue;
    }

    const keys = r.ingredients.map((i) => ({ name: i.name, key: ingredientKey(i.name) }));
    const counted = keys.filter((k) => !STAPLES.has(k.key));
    const matched = have.filter((h) => keys.some((k) => uses(k.key, h)));
    if (!matched.length) continue;
    const missing = counted.filter((k) => !have.some((h) => uses(k.key, h))).map((k) => k.name);
    const coverage = counted.length ? (counted.length - missing.length) / counted.length : 1;
    hits.push({ recipe: r, matched, missing, coverage });
  }

  const sort = opts.sort === 'match' && !have.length ? 'recent' : opts.sort;
  const by: Record<SortBy, (a: SearchHit, b: SearchHit) => number> = {
    match: (a, b) => b.coverage - a.coverage || a.missing.length - b.missing.length,
    title: (a, b) => a.recipe.title.localeCompare(b.recipe.title),
    time: (a, b) => a.recipe.minutes - b.recipe.minutes,
    recent: (a, b) => b.recipe.updatedAt - a.recipe.updatedAt,
  };
  return hits.sort((a, b) => by[sort](a, b) || a.recipe.title.localeCompare(b.recipe.title));
}

/** All tags with how many recipes use them, most used first. */
export function tagCounts(recipes: readonly Recipe[]): { tag: string; count: number }[] {
  const m = new Map<string, number>();
  for (const r of recipes) for (const t of r.tags) m.set(t, (m.get(t) ?? 0) + 1);
  return [...m]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}
