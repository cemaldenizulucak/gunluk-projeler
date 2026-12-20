export const KEYS = {
  state: 'kredi-hesap:state',
  scenarios: 'kredi-hesap:scenarios',
  theme: 'kredi-hesap:theme',
} as const;

export function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Returns false when storage is full or blocked (private mode), so the UI can say so. */
export function writeJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
