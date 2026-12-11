export const KEYS = {
  input: 'json-bicimlendirici:input',
  settings: 'json-bicimlendirici:settings',
  theme: 'json-bicimlendirici:theme',
} as const;

/** Inputs bigger than this are not autosaved (localStorage is ~5 MB per site). */
export const MAX_SAVED_CHARS = 1_000_000;

export function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Returns false when storage is blocked or full, so the UI can say so. */
export function write(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function remove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* storage blocked: nothing to remove */
  }
}
