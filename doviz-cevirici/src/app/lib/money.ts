/** Rates as Frankfurter returns them: units of each currency per 1 unit of `base`. */
export interface RateTable {
  base: string;
  date: string;
  rates: Record<string, number>;
}

export type AmountResult = { ok: true; value: number } | { ok: false; error: string | null };

export const MAX_AMOUNT = 1e12;

/**
 * Reads what people actually type: "1,234.56", "1.234,56", "1 000", "12,5".
 * The last of "," or "." is the decimal mark when both appear. A single comma
 * followed by exactly three digits ("1,234") is a thousands separator.
 */
export function parseAmount(raw: string): AmountResult {
  const text = raw.trim().replace(/[\s_']/g, '');
  if (text === '') return { ok: false, error: null };
  if (text.startsWith('-')) return { ok: false, error: 'Amount must be positive' };
  if (!/^\d[\d.,]*$|^[.,]\d+$/.test(text))
    return { ok: false, error: 'Enter a number, e.g. 1,250.50' };

  let normalised: string;
  const lastComma = text.lastIndexOf(',');
  const lastDot = text.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) {
    const decimal = lastComma > lastDot ? ',' : '.';
    const thousands = decimal === ',' ? '.' : ',';
    normalised = text.split(thousands).join('').replace(decimal, '.');
  } else if (lastComma >= 0) {
    const parts = text.split(',');
    const looksLikeThousands =
      parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && parts[0] !== '0');
    normalised = looksLikeThousands ? parts.join('') : parts.join('.');
  } else {
    const parts = text.split('.');
    // "1.234.567" is thousands; "1.5" is a decimal.
    normalised = parts.length > 2 ? parts.join('') : text;
  }

  if ((normalised.match(/\./g) ?? []).length > 1)
    return { ok: false, error: 'Enter a number, e.g. 1,250.50' };
  const value = Number(normalised);
  if (!Number.isFinite(value)) return { ok: false, error: 'Enter a number, e.g. 1,250.50' };
  if (value > MAX_AMOUNT) return { ok: false, error: 'That amount is too large' };
  return { ok: true, value };
}

/** Value of 1 unit of `code` in the table's base currency terms (base itself is 1). */
function perBase(table: RateTable, code: string): number | undefined {
  return code === table.base ? 1 : table.rates[code];
}

/**
 * Cross rate from one table: how many `to` you get for 1 `from`.
 * One request with base EUR is enough for every pair, so the app never refetches on swap.
 */
export function crossRate(table: RateTable, from: string, to: string): number | undefined {
  if (from === to) return 1;
  const f = perBase(table, from);
  const t = perBase(table, to);
  if (f === undefined || t === undefined || f === 0) return undefined;
  return t / f;
}

export function convert(amount: number, rate: number): number {
  return amount * rate;
}

/** All currency codes in a table, base included, sorted. */
export function currencyCodes(table: RateTable): string[] {
  return [...new Set([table.base, ...Object.keys(table.rates)])].sort();
}

/** Money with the currency's own decimals (JPY has 0) and at least 2 significant digits for tiny values. */
export function formatMoney(value: number, currency: string, locale = 'en-US'): string {
  try {
    const fmt = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
    });
    const digits = fmt.resolvedOptions().maximumFractionDigits ?? 2;
    if (value !== 0 && Math.abs(value) < Math.pow(10, -digits)) {
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency,
        currencyDisplay: 'narrowSymbol',
        maximumSignificantDigits: 3,
      }).format(value);
    }
    return fmt.format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

/** Rates read best with fixed decimals: 1.0842, 34.2150, 157.32; tiny rates keep 5 significant digits (0.0061234). */
export function formatRate(rate: number, locale = 'en-US'): string {
  if (!Number.isFinite(rate)) return '–';
  const abs = Math.abs(rate);
  const options: Intl.NumberFormatOptions =
    abs >= 100
      ? { maximumFractionDigits: 2, minimumFractionDigits: 2 }
      : abs >= 0.01
        ? { maximumFractionDigits: 4, minimumFractionDigits: 4 }
        : { maximumSignificantDigits: 5 };
  return new Intl.NumberFormat(locale, options).format(rate);
}

/** Plain number for the result field and for copying: no symbol, no grouping. */
export function plainNumber(value: number): string {
  const abs = Math.abs(value);
  const decimals = abs >= 1 ? 2 : abs === 0 ? 0 : Math.min(8, Math.ceil(-Math.log10(abs)) + 3);
  return value.toFixed(decimals);
}

const nameCache = new Map<string, string>();

/** English currency name from the browser (no extra API call), falling back to the code. */
export function currencyName(code: string): string {
  const hit = nameCache.get(code);
  if (hit) return hit;
  let name = code;
  try {
    name = new Intl.DisplayNames(['en'], { type: 'currency' }).of(code) ?? code;
  } catch {
    /* old browser: keep the code */
  }
  nameCache.set(code, name);
  return name;
}
