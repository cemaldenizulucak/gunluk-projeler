export const CURRENCIES = ['USD', 'EUR', 'GBP', 'TRY'] as const;
export type Currency = (typeof CURRENCIES)[number];

const cache = new Map<string, Intl.NumberFormat>();
function fmt(currency: Currency, digits: number) {
  const k = currency + digits;
  let f = cache.get(k);
  if (!f) {
    f = new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits });
    cache.set(k, f);
  }
  return f;
}

/** Formats an integer amount of cents. */
export const money = (cents: number, currency: Currency = 'USD', digits = 2) => fmt(currency, digits).format(cents / 100);

export const pct = (n: number, digits = 0) => (n * 100).toFixed(digits) + '%';

export function shortDate(iso: string): string {
  return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}
