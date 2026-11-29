import type { Currency } from './types';

const cache = new Map<string, Intl.NumberFormat>();
function nf(key: string, make: () => Intl.NumberFormat) {
  let f = cache.get(key);
  if (!f) cache.set(key, (f = make()));
  return f;
}

/** Money with sensible precision: small coin prices keep more decimals. */
export function money(n: number | null | undefined, currency: Currency, opts: { compact?: boolean; sign?: boolean } = {}): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '–';
  const abs = Math.abs(n);
  const digits = abs === 0 ? 2 : abs < 0.01 ? 6 : abs < 1 ? 4 : 2;
  const key = `${currency}|${digits}|${opts.compact}|${opts.sign}`;
  return nf(key, () =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency.toUpperCase(),
      minimumFractionDigits: opts.compact ? 0 : Math.min(digits, 2),
      maximumFractionDigits: opts.compact ? 1 : digits,
      notation: opts.compact ? 'compact' : 'standard',
      signDisplay: opts.sign ? 'exceptZero' : 'auto',
    }),
  ).format(n);
}

export function percent(n: number | null | undefined, sign = true): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '–';
  return nf(`pct|${sign}`, () => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2, signDisplay: sign ? 'exceptZero' : 'auto' })).format(n) + '%';
}

export function amount(n: number): string {
  return nf('amt', () => new Intl.NumberFormat('en-US', { maximumFractionDigits: 8 })).format(n);
}

export function trendClass(n: number | null | undefined): string {
  if (!n) return 'text-slate-500 dark:text-slate-400';
  return n > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400';
}
