import { z } from 'zod';
import type { Design } from '../engine/circuit';
import type { Level } from '../engine/levels';
import { formatDesign, parseDesign } from './file';

const KEY = 'latchwork:design';
const THEME = 'latchwork:theme';

export interface Saved {
  design: Design;
  /** What every signal was, so that memory survives a reload. */
  levels: Map<string, Level>;
}

const schema = z.object({ design: z.string(), levels: z.array(z.tuple([z.string(), z.union([z.literal(0), z.literal(1), z.literal(2)])])) });

export function save({ design, levels }: Saved): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify({ design: formatDesign(design), levels: [...levels] }));
    return true;
  } catch {
    return false;
  }
}

/** Null when nothing is saved. Throws when what is saved cannot be read. */
export function load(): Saved | null {
  const text = localStorage.getItem(KEY);
  if (!text) return null;
  const saved = schema.parse(JSON.parse(text));
  return { design: parseDesign(saved.design), levels: new Map(saved.levels) };
}

export function setTheme(dark: boolean) {
  document.documentElement.classList.toggle('dark', dark);
  try {
    localStorage.setItem(THEME, dark ? 'dark' : 'light');
  } catch {
    // The choice then lasts until the page is closed.
  }
}
