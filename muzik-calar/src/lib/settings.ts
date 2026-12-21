import { PALETTES, type PaletteId } from './palettes';

export type Mode = 'bars' | 'wave' | 'radial';
export type Repeat = 'off' | 'all' | 'one';

export interface Settings {
  mode: Mode;
  palette: PaletteId;
  /** Multiplier on band levels, 0.5–2. */
  sensitivity: number;
  /** Release smoothing, 0–0.95. */
  smoothing: number;
  bars: 32 | 64 | 96;
  mirror: boolean;
  peaks: boolean;
  volume: number;
  muted: boolean;
  repeat: Repeat;
}

export const DEFAULT_SETTINGS: Settings = {
  mode: 'bars',
  palette: 'aurora',
  sensitivity: 1,
  smoothing: 0.75,
  bars: 64,
  mirror: false,
  peaks: true,
  volume: 0.8,
  muted: false,
  repeat: 'all',
};

export const MODES: { id: Mode; label: string }[] = [
  { id: 'bars', label: 'Spectrum' },
  { id: 'wave', label: 'Waveform' },
  { id: 'radial', label: 'Radial' },
];

const num = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const oneOf = <T>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);

/**
 * Validates settings read from localStorage. Anything missing, out of range or of the wrong type
 * falls back to its default, so a hand-edited or old saved value can never break the app.
 */
export function parseSettings(raw: unknown): Settings {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_SETTINGS;
  return {
    mode: oneOf(o.mode, MODES.map((m) => m.id), d.mode),
    palette: oneOf(o.palette, PALETTES.map((p) => p.id), d.palette),
    sensitivity: num(o.sensitivity, 0.5, 2, d.sensitivity),
    smoothing: num(o.smoothing, 0, 0.95, d.smoothing),
    bars: oneOf(o.bars, [32, 64, 96] as const, d.bars),
    mirror: bool(o.mirror, d.mirror),
    peaks: bool(o.peaks, d.peaks),
    volume: num(o.volume, 0, 1, d.volume),
    muted: bool(o.muted, d.muted),
    repeat: oneOf(o.repeat, ['off', 'all', 'one'] as const, d.repeat),
  };
}
