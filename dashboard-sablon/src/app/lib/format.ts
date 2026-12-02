const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const usd2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

export const money = (n: number) => usd.format(n);
export const money2 = (n: number) => usd2.format(n);
export const short = (n: number) => '$' + compact.format(n);
export const int = (n: number) => n.toLocaleString('en-US');
export const pct = (n: number, digits = 1) => (n * 100).toFixed(digits) + '%';

export function signedPct(n: number | null): string {
  if (n === null) return 'new';
  const v = (n * 100).toFixed(1);
  return (n > 0 ? '+' : '') + v + '%';
}

export function shortDate(iso: string, withYear = false): string {
  const d = new Date(iso + 'T00:00:00Z');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: withYear ? 'numeric' : undefined, timeZone: 'UTC' });
}
