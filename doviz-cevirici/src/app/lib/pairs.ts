export interface Pair {
  from: string;
  to: string;
}

export interface UrlState extends Pair {
  amount: string;
}

export const MAX_FAVORITES = 12;
export const DEFAULT_FAVORITES: Pair[] = [
  { from: 'EUR', to: 'USD' },
  { from: 'USD', to: 'TRY' },
  { from: 'GBP', to: 'EUR' },
  { from: 'USD', to: 'JPY' },
];
export const POPULAR = ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'TRY', 'CAD', 'AUD', 'CNY', 'SEK'];

const CODE = /^[A-Z]{3}$/;

export function pairKey(p: Pair): string {
  return `${p.from}/${p.to}`;
}

export function isFavorite(list: Pair[], p: Pair): boolean {
  return list.some((f) => f.from === p.from && f.to === p.to);
}

/** Adds the pair to the front, or removes it if already there. Keeps at most MAX_FAVORITES. */
export function toggleFavorite(list: Pair[], p: Pair): Pair[] {
  if (p.from === p.to) return list;
  if (isFavorite(list, p)) return list.filter((f) => !(f.from === p.from && f.to === p.to));
  return [{ from: p.from, to: p.to }, ...list].slice(0, MAX_FAVORITES);
}

/** Validates favourites read from localStorage; anything malformed is dropped, not trusted. */
export function parseFavorites(raw: string | null): Pair[] | null {
  if (raw === null) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return null;
    const seen = new Set<string>();
    const out: Pair[] = [];
    for (const item of data) {
      if (typeof item !== 'object' || item === null) continue;
      const { from, to } = item as Record<string, unknown>;
      if (
        typeof from !== 'string' ||
        typeof to !== 'string' ||
        !CODE.test(from) ||
        !CODE.test(to) ||
        from === to
      )
        continue;
      const key = `${from}/${to}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ from, to });
    }
    return out.slice(0, MAX_FAVORITES);
  } catch {
    return null;
  }
}

/** Shareable state in the hash: #/USD/TRY/250 */
export function serializeHash(s: UrlState): string {
  const amount = s.amount.trim();
  return `#/${s.from}/${s.to}${amount ? `/${encodeURIComponent(amount)}` : ''}`;
}

export function parseHash(hash: string): Partial<UrlState> {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const out: Partial<UrlState> = {};
  const from = parts[0]?.toUpperCase();
  const to = parts[1]?.toUpperCase();
  if (from && CODE.test(from)) out.from = from;
  if (to && CODE.test(to)) out.to = to;
  if (parts[2]) {
    try {
      out.amount = decodeURIComponent(parts[2]).slice(0, 20);
    } catch {
      /* bad escape: ignore amount */
    }
  }
  return out;
}
