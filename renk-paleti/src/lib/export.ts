import { hexToOklchString, hexToRgbString } from './color';
import { uniqueSlugs } from './names';

export const FORMATS = ['css', 'tailwind', 'scss', 'json', 'list'] as const;
export type ExportFormat = (typeof FORMATS)[number];

export const FORMAT_LABELS: Record<ExportFormat, string> = {
  css: 'CSS variables',
  tailwind: 'Tailwind v4 @theme',
  scss: 'SCSS',
  json: 'JSON',
  list: 'Hex list',
};

export function exportPalette(hexes: readonly string[], format: ExportFormat): string {
  const names = uniqueSlugs(hexes);
  switch (format) {
    case 'css':
      return `:root {\n${hexes.map((h, i) => `  --color-${names[i]}: ${h};`).join('\n')}\n}\n`;
    case 'tailwind':
      return `@theme {\n${hexes.map((h, i) => `  --color-${names[i]}: ${hexToOklchString(h)}; /* ${h} */`).join('\n')}\n}\n`;
    case 'scss':
      return hexes.map((h, i) => `$${names[i]}: ${h};`).join('\n') + '\n';
    case 'json':
      return (
        JSON.stringify(
          hexes.map((h, i) => ({ name: names[i], hex: h, rgb: hexToRgbString(h), oklch: hexToOklchString(h) })),
          null,
          2,
        ) + '\n'
      );
    case 'list':
      return hexes.join(', ') + '\n';
  }
}
