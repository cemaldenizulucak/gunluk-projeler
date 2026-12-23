import { COLS, inSheet, parseRef } from './engine/address';
import { MAX_DECIMALS, type CellFormat } from './engine/format';
import { DEFAULT_WIDTH, type SheetData } from './engine/templates';

export const KEYS = { sheet: 'cellgraph:sheet', theme: 'cellgraph:theme' } as const;
export const MIN_WIDTH = 24;
export const MAX_WIDTH = 480;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function isCellName(name: string): boolean {
  const ref = parseRef(name);
  return !!ref && !ref.absR && !ref.absC && inSheet(ref.r, ref.c);
}

function readFormat(v: unknown): CellFormat | null {
  if (!isRecord(v)) return null;
  const { style, decimals, bold, align } = v;
  const format: CellFormat = {};
  if (style === 'number' || style === 'currency' || style === 'percent') format.style = style;
  if (
    typeof decimals === 'number' &&
    Number.isInteger(decimals) &&
    decimals >= 0 &&
    decimals <= MAX_DECIMALS
  ) {
    format.decimals = decimals;
  }
  if (bold === true) format.bold = true;
  if (align === 'left' || align === 'center' || align === 'right') format.align = align;
  return Object.keys(format).length ? format : null;
}

/** Checks saved data piece by piece and drops anything that does not fit, instead of trusting it. */
export function readSheet(data: unknown): SheetData | null {
  if (!isRecord(data) || !isRecord(data['cells'])) return null;
  const cells: SheetData['cells'] = {};
  for (const [name, raw] of Object.entries(data['cells'])) {
    if (isCellName(name) && typeof raw === 'string' && raw !== '') cells[name.toUpperCase()] = raw;
  }
  const formats: SheetData['formats'] = {};
  for (const [name, value] of Object.entries(isRecord(data['formats']) ? data['formats'] : {})) {
    const format = isCellName(name) ? readFormat(value) : null;
    if (format) formats[name.toUpperCase()] = format;
  }
  const saved: unknown[] = Array.isArray(data['widths']) ? data['widths'] : [];
  const widths = Array.from({ length: COLS }, (_, i) => {
    const w = saved[i];
    return typeof w === 'number' && w >= MIN_WIDTH && w <= MAX_WIDTH ? w : DEFAULT_WIDTH;
  });
  return { cells, formats, widths };
}

export function loadSheet(): SheetData | null {
  try {
    return readSheet(JSON.parse(localStorage.getItem(KEYS.sheet) ?? 'null'));
  } catch {
    return null;
  }
}

/** False when the browser refuses to store (private mode, full disk). */
export function saveSheet(data: SheetData): boolean {
  try {
    localStorage.setItem(KEYS.sheet, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function saveTheme(theme: 'dark' | 'light'): void {
  try {
    localStorage.setItem(KEYS.theme, theme);
  } catch {
    // The theme still applies for this visit.
  }
}
