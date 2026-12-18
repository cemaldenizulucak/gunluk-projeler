import { deltaE } from './color';

/** A small, hand-picked list of everyday colour words. Nearest match in OKLab wins. */
const NAMES: ReadonlyArray<readonly [string, string]> = [
  ['Black', '#000000'], ['Charcoal', '#2f3437'], ['Slate', '#5a6470'], ['Grey', '#8a8f94'],
  ['Silver', '#c4c8cc'], ['Snow', '#f7f7f5'], ['White', '#ffffff'], ['Ivory', '#fbf6e4'],
  ['Cream', '#f3e5c0'], ['Sand', '#d8c39a'], ['Tan', '#c19a6b'], ['Brown', '#7b4b2a'],
  ['Chocolate', '#4a2c1d'], ['Maroon', '#6d1a24'], ['Burgundy', '#8c1c3a'], ['Crimson', '#c8102e'],
  ['Red', '#e53935'], ['Tomato', '#f0624a'], ['Coral', '#f88870'], ['Salmon', '#f7a58f'],
  ['Peach', '#fbcfae'], ['Orange', '#f58a1f'], ['Rust', '#b4501f'], ['Amber', '#f5b000'],
  ['Mustard', '#d2a925'], ['Gold', '#e8c547'], ['Lemon', '#f8e66a'], ['Butter', '#fbf0a8'],
  ['Olive', '#7b7a2c'], ['Lime', '#a3d35a'], ['Chartreuse', '#c8e64a'], ['Green', '#3c9a4f'],
  ['Forest', '#1f5131'], ['Moss', '#5d7a43'], ['Sage', '#a3b899'], ['Mint', '#a8e6c8'],
  ['Emerald', '#159a6c'], ['Jade', '#3fa48a'], ['Teal', '#127a7a'], ['Aqua', '#5fd4d4'],
  ['Turquoise', '#2cc0b8'], ['Cyan', '#1fb5d8'], ['Sky', '#7fc8f0'], ['Powder', '#c4def2'],
  ['Azure', '#2b8de0'], ['Blue', '#2f5fd0'], ['Cobalt', '#1f3f9a'], ['Navy', '#15204a'],
  ['Midnight', '#1b1f3b'], ['Indigo', '#3f3a9a'], ['Periwinkle', '#9aa4ee'], ['Lavender', '#c8b8ee'],
  ['Violet', '#7e4fd0'], ['Purple', '#6b2f98'], ['Plum', '#5a2a52'], ['Orchid', '#c86fc8'],
  ['Magenta', '#d02aa0'], ['Fuchsia', '#e84ab8'], ['Pink', '#f49ac0'], ['Blush', '#f6cdd6'],
  ['Rose', '#e0527a'], ['Raspberry', '#b0245a'],
];

export function colorName(hex: string): string {
  let best = NAMES[0]![0];
  let bestD = Infinity;
  for (const [name, ref] of NAMES) {
    const d = deltaE(hex, ref);
    if (d < bestD) {
      bestD = d;
      best = name;
    }
  }
  return best;
}

/** CSS-safe slug names, de-duplicated ("teal", "teal-2"). */
export function uniqueSlugs(hexes: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return hexes.map((hex) => {
    const base = colorName(hex).toLowerCase();
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  });
}
