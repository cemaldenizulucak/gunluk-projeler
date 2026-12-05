export const KEYS = {
  resume: 'cv-olusturucu:resume',
  settings: 'cv-olusturucu:settings',
  theme: 'cv-olusturucu:theme',
} as const;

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
