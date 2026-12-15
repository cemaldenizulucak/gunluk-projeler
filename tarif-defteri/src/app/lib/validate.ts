import { Ingredient, Recipe } from './types';

/** Result of reading a backup file: the valid recipes and a readable reason for each skipped one. */
export interface ImportResult {
  recipes: Recipe[];
  errors: string[];
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function readIngredient(v: unknown): Ingredient | null {
  if (!isObj(v) || !isStr(v['name']) || !v['name'].trim()) return null;
  const amount = v['amount'] === null || v['amount'] === undefined ? null : v['amount'];
  if (amount !== null && (!isNum(amount) || amount < 0)) return null;
  return { amount, unit: isStr(v['unit']) ? v['unit'] : '', name: v['name'].trim() };
}

function readRecipe(v: unknown, index: number): Recipe | string {
  const where = `Recipe #${index + 1}`;
  if (!isObj(v)) return `${where}: not an object`;
  if (!isStr(v['title']) || !v['title'].trim()) return `${where}: missing title`;
  const title = v['title'].trim();
  if (!Array.isArray(v['ingredients']) || !v['ingredients'].length)
    return `${title}: no ingredients`;
  const ingredients = v['ingredients'].map(readIngredient);
  if (ingredients.some((i) => i === null)) return `${title}: an ingredient is invalid`;
  if (!Array.isArray(v['steps']) || !v['steps'].every(isStr))
    return `${title}: steps must be a list of text`;
  const servings = isNum(v['servings']) && v['servings'] >= 1 ? Math.round(v['servings']) : null;
  if (servings === null) return `${title}: servings must be 1 or more`;
  const now = Date.now();
  return {
    id: isStr(v['id']) && v['id'] ? v['id'] : crypto.randomUUID(),
    title,
    description: isStr(v['description']) ? v['description'] : '',
    servings,
    minutes: isNum(v['minutes']) && v['minutes'] >= 0 ? Math.round(v['minutes']) : 0,
    tags: Array.isArray(v['tags'])
      ? v['tags']
          .filter(isStr)
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean)
      : [],
    ingredients: ingredients as Ingredient[],
    steps: (v['steps'] as string[]).map((s) => s.trim()).filter(Boolean),
    favorite: v['favorite'] === true,
    createdAt: isNum(v['createdAt']) ? v['createdAt'] : now,
    updatedAt: isNum(v['updatedAt']) ? v['updatedAt'] : now,
  };
}

/** Accepts `{ recipes: [...] }` (our export) or a bare array. Never throws. */
export function parseBackup(text: string): ImportResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { recipes: [], errors: ['The file is not valid JSON.'] };
  }
  const list = Array.isArray(data)
    ? data
    : isObj(data) && Array.isArray(data['recipes'])
      ? data['recipes']
      : null;
  if (!list) return { recipes: [], errors: ['Expected a list of recipes.'] };
  const recipes: Recipe[] = [];
  const errors: string[] = [];
  list.forEach((v, i) => {
    const r = readRecipe(v, i);
    if (typeof r === 'string') errors.push(r);
    else recipes.push(r);
  });
  return { recipes, errors };
}

export function makeBackup(recipes: readonly Recipe[]): string {
  return JSON.stringify({ app: 'recipe-box', version: 1, recipes }, null, 2);
}
