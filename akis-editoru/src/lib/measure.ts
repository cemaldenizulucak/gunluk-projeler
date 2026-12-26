export const FONT = "'Schibsted Grotesk Variable', ui-sans-serif, system-ui, 'Segoe UI', sans-serif";

let context: CanvasRenderingContext2D | null | undefined;
const widths = new Map<string, number>();

/** Width of a text in pixels. SVG text does not wrap or shorten itself, so the cards need this. */
export function textWidth(text: string, size: number, weight = 400): number {
  const key = `${size}/${weight}/${text}`;
  const known = widths.get(key);
  if (known !== undefined) return known;
  context ??= typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  let width = text.length * size * 0.55;
  if (context) {
    context.font = `${weight} ${size}px ${FONT}`;
    width = context.measureText(text).width;
  }
  if (widths.size > 5000) widths.clear();
  widths.set(key, width);
  return width;
}

/** Shortens a text with an ellipsis so that it fits. */
export function fitText(text: string, max: number, size: number, weight = 400): string {
  const line = text.replace(/\s+/g, ' ').slice(0, 300);
  if (textWidth(line, size, weight) <= max) return line;
  let low = 0;
  let high = line.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (textWidth(`${line.slice(0, middle).trimEnd()}…`, size, weight) <= max) low = middle;
    else high = middle - 1;
  }
  return low === 0 ? '…' : `${line.slice(0, low).trimEnd()}…`;
}

/** Breaks a text into at most `lines` lines. */
export function wrapText(text: string, max: number, size: number, lines: number, weight = 400): string[] {
  const result: string[] = [];
  let line = '';
  const words = text.split(/\s+/).filter(Boolean);
  for (const [index, word] of words.entries()) {
    const longer = line ? `${line} ${word}` : word;
    if (line === '' || textWidth(longer, size, weight) <= max) line = longer;
    else if (result.length === lines - 1) {
      line = [line, ...words.slice(index)].join(' ');
      break;
    } else {
      result.push(line);
      line = word;
    }
  }
  if (line) result.push(line);
  return result.map((part) => fitText(part, max, size, weight));
}
