import { normalizeHex } from './color';
import { HARMONIES, type Harmony, type Slot } from './generate';
import { MAX_COLORS, MIN_COLORS } from './palette';

export const STORAGE_KEY = 'palettelab:v1';

export interface SavedPalette {
  id: string;
  name: string;
  colors: string[];
  createdAt: string;
}

export interface Persisted {
  slots: Slot[];
  harmony: Harmony;
  saved: SavedPalette[];
}

export const DEFAULT_SLOTS: Slot[] = ['#264653', '#2a9d8f', '#e9c46a', '#f4a261', '#e76f51'].map((hex) => ({ hex, locked: false }));

export function defaults(): Persisted {
  return { slots: DEFAULT_SLOTS.map((s) => ({ ...s })), harmony: 'auto', saved: [] };
}

function validColors(v: unknown): string[] | null {
  if (!Array.isArray(v) || v.length < MIN_COLORS || v.length > MAX_COLORS) return null;
  const out = v.map((x) => (typeof x === 'string' ? normalizeHex(x) : null));
  return out.every((x): x is string => x !== null) ? out : null;
}

/**
 * Reads and validates saved state. Anything malformed falls back to defaults
 * (and `corrupt` is set so the UI can say so) instead of crashing the app.
 */
export function load(storage: Pick<Storage, 'getItem'> = localStorage): { data: Persisted; corrupt: boolean } {
  let raw: string | null = null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return { data: defaults(), corrupt: false };
  }
  if (raw === null) return { data: defaults(), corrupt: false };
  try {
    const p = JSON.parse(raw) as Record<string, unknown>;
    const slotsIn = Array.isArray(p.slots) ? (p.slots as unknown[]) : [];
    const colors = validColors(slotsIn.map((s) => (s && typeof s === 'object' ? (s as Slot).hex : null)));
    if (!colors) throw new Error('bad slots');
    const slots = colors.map((hex, i) => ({ hex, locked: Boolean((slotsIn[i] as Slot).locked) }));
    const harmony = HARMONIES.includes(p.harmony as Harmony) ? (p.harmony as Harmony) : 'auto';
    const saved: SavedPalette[] = [];
    for (const s of Array.isArray(p.saved) ? (p.saved as unknown[]) : []) {
      if (!s || typeof s !== 'object') continue;
      const o = s as Record<string, unknown>;
      const c = validColors(o.colors);
      if (c && typeof o.id === 'string' && typeof o.name === 'string') {
        saved.push({ id: o.id, name: o.name.slice(0, 60), colors: c, createdAt: typeof o.createdAt === 'string' ? o.createdAt : '' });
      }
    }
    return { data: { slots, harmony, saved }, corrupt: false };
  } catch {
    return { data: defaults(), corrupt: true };
  }
}

export function save(data: Persisted, storage: Pick<Storage, 'setItem'> = localStorage): boolean {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false; // quota exceeded or storage disabled (private mode)
  }
}

/** "#264653-2a9d8f-e9c46a" style hash; short, readable and safe in a URL. */
export function toHash(hexes: readonly string[]): string {
  return '#' + hexes.map((h) => h.replace('#', '')).join('-');
}

export function fromHash(hash: string): string[] | null {
  const body = hash.replace(/^#\/?/, '');
  if (!body) return null;
  return validColors(body.split('-'));
}
