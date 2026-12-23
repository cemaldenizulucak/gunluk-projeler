import { CellError, numberText, type Scalar } from './values';

export type NumberStyle = 'auto' | 'number' | 'currency' | 'percent';
export type Align = 'left' | 'center' | 'right';

export interface CellFormat {
  style?: NumberStyle;
  decimals?: number;
  bold?: boolean;
  align?: Align;
}

export const MAX_DECIMALS = 6;

const formatters = new Map<string, Intl.NumberFormat>();

function formatter(style: 'number' | 'currency' | 'percent', decimals: number): Intl.NumberFormat {
  const id = `${style}${decimals}`;
  let f = formatters.get(id);
  if (!f) {
    f = new Intl.NumberFormat('en-US', {
      style: style === 'number' ? 'decimal' : style,
      currency: 'USD',
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    formatters.set(id, f);
  }
  return f;
}

/** The text a cell shows. */
export function displayValue(value: Scalar, format: CellFormat = {}): string {
  if (value === null) return '';
  if (value instanceof CellError) return value.code;
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'string') return value;
  const { style = 'auto', decimals } = format;
  if (style === 'auto')
    return decimals === undefined
      ? shortNumber(value)
      : formatter('number', decimals).format(value);
  return formatter(style, decimals ?? 2).format(value);
}

/** Enough digits to be useful, few enough to fit a normal column. */
function shortNumber(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1e12 || (abs > 0 && abs < 1e-6)) return n.toExponential(4).replace(/\.?0+e/, 'e');
  return numberText(Number(n.toFixed(6)));
}

export function defaultAlign(value: Scalar): Align {
  if (typeof value === 'number') return 'right';
  return typeof value === 'boolean' || value instanceof CellError ? 'center' : 'left';
}

/** Formats that typing itself implies: 5% → percent, $5 → currency. */
export function impliedFormat(raw: string): CellFormat | null {
  if (/^\s*[+-]?[\d.,]+%\s*$/.test(raw))
    return { style: 'percent', decimals: /\.(\d+)/.exec(raw)?.[1].length ?? 0 };
  if (/^\s*[+-]?\$[\d.,]+\s*$/.test(raw)) return { style: 'currency' };
  return null;
}
