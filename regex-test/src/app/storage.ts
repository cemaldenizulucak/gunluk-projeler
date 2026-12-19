import { parseState, type TesterState } from './lib/state';

export const KEYS = {
  state: 'regex-test:state',
  theme: 'regex-test:theme',
} as const;

export function loadState(): TesterState | null {
  try {
    const raw = localStorage.getItem(KEYS.state);
    return raw ? parseState(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/** Returns false when storage is full or blocked, so the UI can say so. */
export function saveState(s: TesterState): boolean {
  try {
    localStorage.setItem(KEYS.state, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

export function loadTheme(): 'dark' | 'light' | null {
  try {
    const t = localStorage.getItem(KEYS.theme);
    return t === 'dark' || t === 'light' ? t : null;
  } catch {
    return null;
  }
}

export function saveTheme(t: 'dark' | 'light'): void {
  try {
    localStorage.setItem(KEYS.theme, t);
  } catch {
    /* theme just won't persist */
  }
}
