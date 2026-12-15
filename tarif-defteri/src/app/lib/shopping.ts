import { formatAmount, ingredientKey, prettyUnit, toBase } from './quantity';
import { Ingredient, ShoppingItem } from './types';

/**
 * Adds a recipe's ingredients (scaled by `factor`) to the list. Lines with the same ingredient and a
 * compatible unit are summed: "200 g flour" + "0.5 kg flour" → "700 g flour". Returns a new array.
 */
export function addToList(
  list: readonly ShoppingItem[],
  ingredients: readonly Ingredient[],
  factor: number,
  source: string,
): ShoppingItem[] {
  const out = list.map((i) => ({ ...i, sources: [...i.sources] }));
  for (const ing of ingredients) {
    const base = ing.amount === null ? null : toBase(ing.amount * factor, ing.unit);
    const unit = base?.unit ?? '';
    const key = `${ingredientKey(ing.name)}|${unit}`;
    const existing = out.find((i) => i.key === key);
    if (existing) {
      if (existing.amount !== null && base) existing.amount += base.amount;
      else if (base) existing.amount = base.amount;
      existing.checked = false;
      if (!existing.sources.includes(source)) existing.sources.push(source);
    } else {
      out.push({
        key,
        name: ing.name,
        amount: base?.amount ?? null,
        unit,
        checked: false,
        sources: [source],
      });
    }
  }
  return out;
}

export function formatItem(i: ShoppingItem): string {
  if (i.amount === null) return i.name;
  const p = prettyUnit(i.amount, i.unit);
  const n = formatAmount(p.amount, p.unit);
  return p.unit ? `${n} ${p.unit} ${i.name}` : `${n} ${i.name}`;
}

/** Unchecked first, then alphabetical: what you still need to buy stays at the top. */
export function sortList(list: readonly ShoppingItem[]): ShoppingItem[] {
  return [...list].sort(
    (a, b) => Number(a.checked) - Number(b.checked) || a.name.localeCompare(b.name),
  );
}

/** Plain text for pasting into a chat or notes app. */
export function listAsText(list: readonly ShoppingItem[]): string {
  return sortList(list)
    .map((i) => `${i.checked ? '[x]' : '[ ]'} ${formatItem(i)}`)
    .join('\n');
}
