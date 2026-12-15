import { Ingredient } from './types';

const UNICODE_FRACTIONS: Record<string, number> = {
  '¼': 0.25,
  '½': 0.5,
  '¾': 0.75,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '⅛': 0.125,
  '⅜': 0.375,
  '⅝': 0.625,
  '⅞': 0.875,
};

/** Spelling variants → canonical unit. */
const UNIT_ALIASES: Record<string, string> = {
  g: 'g',
  gr: 'g',
  gram: 'g',
  grams: 'g',
  kg: 'kg',
  kilo: 'kg',
  kilos: 'kg',
  ml: 'ml',
  l: 'l',
  liter: 'l',
  liters: 'l',
  litre: 'l',
  litres: 'l',
  tsp: 'tsp',
  teaspoon: 'tsp',
  teaspoons: 'tsp',
  tbsp: 'tbsp',
  tablespoon: 'tbsp',
  tablespoons: 'tbsp',
  cup: 'cup',
  cups: 'cup',
  pinch: 'pinch',
  pinches: 'pinch',
  clove: 'clove',
  cloves: 'clove',
  can: 'can',
  cans: 'can',
  slice: 'slice',
  slices: 'slice',
  bunch: 'bunch',
};

export const KNOWN_UNITS = [...new Set(Object.values(UNIT_ALIASES))];

/** Units that can be converted to a smaller base unit for merging and nicer display. */
const BASE: Record<string, { base: string; factor: number }> = {
  kg: { base: 'g', factor: 1000 },
  l: { base: 'ml', factor: 1000 },
};

/** "1", "1.5", "1,5", "1/2", "1 1/2", "½", "1½" → number, or null when it is not a quantity. */
export function parseAmount(raw: string): number | null {
  const s = raw.trim().replace(',', '.');
  for (const [ch, v] of Object.entries(UNICODE_FRACTIONS)) {
    if (s.endsWith(ch)) {
      const whole = s.slice(0, -1).trim();
      const w = whole === '' ? 0 : Number(whole);
      return Number.isFinite(w) ? w + v : null;
    }
  }
  const mixed = /^(\d+)\s+(\d+)\/(\d+)$/.exec(s);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const frac = /^(\d+)\/(\d+)$/.exec(s);
  if (frac) return Number(frac[2]) === 0 ? null : Number(frac[1]) / Number(frac[2]);
  if (!/^\d*\.?\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/**
 * Parses a free-text line such as "1 1/2 cups flour", "200g sugar", "2 eggs" or "Salt, to taste".
 * Anything after the amount and an optional known unit is the ingredient name.
 */
export function parseIngredient(line: string): Ingredient | null {
  const text = line.trim().replace(/\s+/g, ' ');
  if (!text) return null;
  const m =
    /^((?:\d+\s+\d+\/\d+)|(?:\d+\/\d+)|(?:\d*[.,]?\d+\s?[¼½¾⅓⅔⅛⅜⅝⅞]?)|[¼½¾⅓⅔⅛⅜⅝⅞])\s*(.*)$/.exec(
      text,
    );
  if (!m) return { amount: null, unit: '', name: text };
  const amount = parseAmount(m[1]);
  if (amount === null) return { amount: null, unit: '', name: text };
  let rest = m[2].trim();
  let unit = '';
  const u = /^([a-zA-Z]+)\.?(?:\s+(?:of\s+)?|$)(.*)$/.exec(rest);
  if (u && UNIT_ALIASES[u[1].toLowerCase()]) {
    unit = UNIT_ALIASES[u[1].toLowerCase()];
    rest = u[2].trim();
  }
  return { amount, unit, name: rest || text };
}

/** Rounds to something a cook can measure: whole grams, quarter cups, 2 decimals otherwise. */
export function roundForUnit(n: number, unit: string): number {
  if (unit === 'g' || unit === 'ml') return n >= 10 ? Math.round(n) : Math.round(n * 10) / 10;
  return Math.round(n * 100) / 100;
}

const NICE_FRACTIONS: [number, string][] = [
  [1 / 8, '⅛'],
  [1 / 4, '¼'],
  [1 / 3, '⅓'],
  [3 / 8, '⅜'],
  [1 / 2, '½'],
  [5 / 8, '⅝'],
  [2 / 3, '⅔'],
  [3 / 4, '¾'],
  [7 / 8, '⅞'],
];

/** 1.5 → "1½", 0.333 → "⅓", 2 → "2", 1.37 → "1.37". Metric units always use decimals. */
export function formatAmount(n: number, unit = ''): string {
  if (unit === 'g' || unit === 'ml' || unit === 'kg' || unit === 'l') {
    return String(roundForUnit(n, unit));
  }
  const whole = Math.floor(n + 1e-9);
  const frac = n - whole;
  if (frac < 0.02) return String(whole);
  if (frac > 0.98) return String(whole + 1);
  for (const [v, glyph] of NICE_FRACTIONS) {
    if (Math.abs(frac - v) < 0.02) return whole === 0 ? glyph : `${whole}${glyph}`;
  }
  return String(Math.round(n * 100) / 100);
}

/** Moves big metric amounts up a unit: 1500 g → 1.5 kg, 750 ml stays. */
export function prettyUnit(amount: number, unit: string): { amount: number; unit: string } {
  if (unit === 'g' && amount >= 1000) return { amount: amount / 1000, unit: 'kg' };
  if (unit === 'ml' && amount >= 1000) return { amount: amount / 1000, unit: 'l' };
  return { amount, unit };
}

export function toBase(amount: number, unit: string): { amount: number; unit: string } {
  const b = BASE[unit];
  return b ? { amount: amount * b.factor, unit: b.base } : { amount, unit };
}

export function formatIngredient(i: Ingredient, factor = 1): string {
  if (i.amount === null) return i.name;
  const base = toBase(i.amount * factor, i.unit);
  const { amount, unit } = prettyUnit(base.amount, base.unit);
  const n = formatAmount(amount, unit);
  return unit ? `${n} ${unit} ${i.name}` : `${n} ${i.name}`;
}

/** Lower-case, singular-ish key used to match ingredients ("Tomatoes" ≈ "tomato"). */
export function ingredientKey(name: string): string {
  const s = name
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/,.*$/, '')
    .replace(/[^a-z0-9çğıöşü\s-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return s
    .split(' ')
    .map((w) =>
      w.length > 3 && w.endsWith('oes')
        ? w.slice(0, -2)
        : w.length > 3 && w.endsWith('s') && !w.endsWith('ss')
          ? w.slice(0, -1)
          : w,
    )
    .join(' ');
}

export function scaleFactor(baseServings: number, wanted: number): number {
  if (!(baseServings > 0) || !(wanted > 0)) return 1;
  return wanted / baseServings;
}
