import type { Flow } from '../engine/graph';
import { fromFile, toFile } from '../flow/file';

const FLOW_KEY = 'millrace:flow';
const THEME_KEY = 'millrace:theme';

/** Returns null when nothing was saved. Throws a FileError when the saved flow cannot be read. */
export function loadFlow(): Flow | null {
  const saved = read(FLOW_KEY);
  return saved === null ? null : fromFile(saved);
}

/** False when the browser refused, for example because storage is full. */
export const saveFlow = (flow: Flow): boolean => write(FLOW_KEY, toFile(flow));
export const saveTheme = (theme: 'light' | 'dark'): boolean => write(THEME_KEY, theme);

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function download(name: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
