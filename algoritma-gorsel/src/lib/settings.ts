import { ALGORITHM_IDS, isAlgorithmId } from './algorithms';
import { clamp, isPattern, MAX_SIZE, MAX_VALUE, MIN_SIZE, type Pattern } from './input';
import type { AlgorithmId } from './types';

export type Mode = 'single' | 'race';

export interface Settings {
  mode: Mode;
  algo: AlgorithmId;
  race: AlgorithmId[];
  pattern: Pattern;
  size: number;
  seed: number;
  /** User-typed values; when set they replace the generated array. */
  custom: number[] | null;
  /** Steps per second. */
  speed: number;
}

export const DEFAULTS: Settings = {
  mode: 'single',
  algo: 'quick',
  race: [...ALGORITHM_IDS],
  pattern: 'random',
  size: 40,
  seed: 42,
  custom: null,
  speed: 40,
};

export const MIN_SPEED = 1;
export const MAX_SPEED = 1000;

/** Serialises the shareable part of the settings into a URL hash like `#mode=race&n=40&seed=7`. */
export function toHash(s: Settings): string {
  const p = new URLSearchParams();
  p.set('mode', s.mode);
  p.set('algo', s.algo);
  if (s.race.join() !== ALGORITHM_IDS.join()) p.set('race', s.race.join(','));
  if (s.custom) p.set('values', s.custom.join(','));
  else {
    p.set('data', s.pattern);
    p.set('n', String(s.size));
    p.set('seed', String(s.seed));
  }
  p.set('speed', String(s.speed));
  return '#' + p.toString();
}

/** Reads settings from a hash (or JSON from storage), ignoring anything invalid instead of crashing. */
export function fromHash(hash: string, base: Settings = DEFAULTS): Settings {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const s: Settings = { ...base, race: [...base.race], custom: base.custom ? [...base.custom] : null };
  const mode = p.get('mode');
  if (mode === 'single' || mode === 'race') s.mode = mode;
  const algo = p.get('algo');
  if (isAlgorithmId(algo)) s.algo = algo;
  const race = p.get('race');
  if (race !== null) {
    const ids = ALGORITHM_IDS.filter((id) => race.split(',').includes(id));
    if (ids.length >= 2) s.race = ids;
  }
  const data = p.get('data');
  if (isPattern(data)) s.pattern = data;
  const n = int(p.get('n'));
  if (n !== null) s.size = clamp(n, MIN_SIZE, MAX_SIZE);
  const seed = int(p.get('seed'));
  if (seed !== null) s.seed = seed;
  const speed = int(p.get('speed'));
  if (speed !== null) s.speed = clamp(speed, MIN_SPEED, MAX_SPEED);
  const values = p.get('values');
  if (values !== null) {
    const v = values.split(',').map(Number);
    s.custom = v.length >= 2 && v.length <= MAX_SIZE && v.every((x) => Number.isInteger(x) && x >= 1 && x <= MAX_VALUE) ? v : null;
  } else if (p.has('data') || p.has('n') || p.has('seed')) {
    s.custom = null;
  }
  return s;
}

function int(v: string | null): number | null {
  if (v === null || !/^\d{1,9}$/.test(v)) return null;
  return Number(v);
}

const STORAGE_KEY = 'sortlab:settings';

export function loadSettings(hash: string): Settings {
  let base = DEFAULTS;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) base = fromHash(saved);
  } catch {
    /* storage blocked: use defaults */
  }
  return hash.length > 1 ? fromHash(hash, base) : base;
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEY, toHash(s));
  } catch {
    /* ignore quota / privacy mode */
  }
}
