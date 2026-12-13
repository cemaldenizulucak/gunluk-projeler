export const KEYS = {
  favorites: 'doviz-cevirici:favorites',
  last: 'doviz-cevirici:last',
  rates: 'doviz-cevirici:rates',
  range: 'doviz-cevirici:range',
  theme: 'doviz-cevirici:theme',
} as const;

export function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Returns false when storage is blocked or full; the app keeps working in memory. */
export function write(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
