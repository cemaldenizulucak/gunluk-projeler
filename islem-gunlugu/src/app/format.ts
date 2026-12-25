const cache = new Map<string, Intl.NumberFormat>();
function formatter(key: string, options: Intl.NumberFormatOptions) {
  let f = cache.get(key);
  if (!f) cache.set(key, (f = new Intl.NumberFormat('en-US', options)));
  return f;
}

/** A real minus sign: it is as wide as the plus, so signed columns line up. */
const minus = (s: string) => s.replace('-', '−');

/** Cents are dropped from `wholeFrom` up, where they no longer say anything. */
export function money(value: number, currency: string, signed = false, wholeFrom = 1000): string {
  const whole = Math.abs(value) >= wholeFrom;
  const f = formatter(`${currency}|${whole}|${signed}`, {
    style: 'currency',
    currency,
    signDisplay: signed ? 'exceptZero' : 'auto',
    ...(whole ? { maximumFractionDigits: 0 } : {}),
  });
  return minus(f.format(value || 0)); // -0 would print as −$0
}

export function rText(value: number | null): string {
  if (value === null) return '–';
  const f = formatter('r', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: 'exceptZero',
  });
  return `${minus(f.format(value))}R`;
}

export function percent(value: number | null, digits = 0): string {
  if (value === null) return '–';
  const f = formatter(`p${digits}`, { style: 'percent', maximumFractionDigits: digits });
  return minus(f.format(value));
}

export function plain(value: number | null, digits = 8): string {
  if (value === null) return '–';
  return minus(formatter(`n${digits}`, { maximumFractionDigits: digits }).format(value));
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function dayText(at: string): string {
  return `${Number(at.slice(8, 10))} ${MONTHS[Number(at.slice(5, 7)) - 1]} ${at.slice(0, 4)}`;
}

export const timeText = (at: string) => `${dayText(at)}, ${at.slice(11, 16)}`;
export const monthText = (month: string) =>
  `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

/** Text colour for a result. The sign is always printed too, so colour is never the only cue. */
export const tone = (value: number | null) =>
  value === null || value === 0 ? '' : value > 0 ? 'text-gain' : 'text-loss';
