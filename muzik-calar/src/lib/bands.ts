/**
 * Turning an FFT into something worth drawing.
 *
 * An AnalyserNode returns linearly spaced frequency bins (e.g. 1024 bins of ~21.5 Hz at 44.1 kHz).
 * Human hearing is logarithmic, so drawing the bins as they are would spend most of the screen on
 * treble. These helpers group bins into log-spaced bands, then smooth them over time so the bars
 * rise fast and fall gently, and keep "peak caps" that drift down after a hit.
 */

/** One display band: the half-open bin range [start, end) it averages. */
export interface Band {
  start: number;
  end: number;
  /** Centre frequency in Hz, for labels and tests. */
  hz: number;
}

/**
 * Splits `binCount` FFT bins into `bandCount` log-spaced bands between `minHz` and `maxHz`.
 * Every band gets at least one bin, and bands never overlap or go backwards, even at the low end
 * where several log steps fall inside the same bin.
 */
export function createBands(
  binCount: number,
  sampleRate: number,
  bandCount: number,
  minHz = 30,
  maxHz = 16000,
): Band[] {
  if (binCount < 1 || bandCount < 1) return [];
  const nyquist = sampleRate / 2;
  const binHz = nyquist / binCount;
  const hi = Math.min(maxHz, nyquist);
  const lo = Math.max(1, Math.min(minHz, hi / 2));
  const bands: Band[] = [];
  let prevEnd = Math.max(1, Math.floor(lo / binHz)); // skip the DC bin
  for (let i = 0; i < bandCount; i++) {
    const fEnd = lo * Math.pow(hi / lo, (i + 1) / bandCount);
    let end = Math.round(fEnd / binHz);
    end = Math.max(end, prevEnd + 1);
    // Leave room for the remaining bands so the last ones are not empty.
    end = Math.min(end, binCount - (bandCount - 1 - i));
    const start = Math.min(prevEnd, end - 1);
    bands.push({ start, end, hz: ((start + end) / 2) * binHz });
    prevEnd = end;
  }
  return bands;
}

/**
 * Averages byte-scaled FFT data (0–255) into bands and writes 0–1 values into `out`.
 * `gain` is the user's sensitivity; results are clamped to 1.
 */
export function measureBands(data: ArrayLike<number>, bands: Band[], out: Float32Array, gain = 1): Float32Array {
  for (let i = 0; i < bands.length && i < out.length; i++) {
    const b = bands[i]!;
    let sum = 0;
    let max = 0;
    for (let j = b.start; j < b.end; j++) {
      const v = data[j] ?? 0;
      sum += v;
      if (v > max) max = v;
    }
    // Blend mean and max: pure mean makes wide treble bands look dead, pure max is jittery.
    const n = Math.max(1, b.end - b.start);
    const v = ((sum / n) * 0.6 + max * 0.4) / 255;
    out[i] = Math.min(1, v * gain);
  }
  return out;
}

/**
 * Exponential smoothing with separate attack (rising) and release (falling) speeds, so a kick
 * drum jumps up immediately and decays smoothly. `smoothing` 0 = raw, 0.95 = very slow.
 */
export function smoothInto(current: Float32Array, target: Float32Array, smoothing: number): Float32Array {
  const release = Math.min(0.98, Math.max(0, smoothing));
  const attack = release * 0.35;
  for (let i = 0; i < current.length; i++) {
    const c = current[i]!;
    const t = target[i] ?? 0;
    const k = t > c ? attack : release;
    current[i] = c * k + t * (1 - k);
  }
  return current;
}

/**
 * Peak caps: jump to any higher value, hold for `holdS`, then fall at `fallPerS` (in 0–1 units
 * per second). `holds` keeps the remaining hold time per band.
 */
export function updatePeaks(
  peaks: Float32Array,
  holds: Float32Array,
  values: Float32Array,
  dt: number,
  holdS = 0.35,
  fallPerS = 0.9,
): void {
  for (let i = 0; i < peaks.length; i++) {
    const v = values[i] ?? 0;
    if (v >= peaks[i]!) {
      peaks[i] = v;
      holds[i] = holdS;
    } else if (holds[i]! > 0) {
      holds[i] = holds[i]! - dt;
    } else {
      peaks[i] = Math.max(v, peaks[i]! - fallPerS * dt);
    }
  }
}

export interface Energies {
  bass: number;
  mid: number;
  treble: number;
}

/** Average 0–1 level in the classic three ranges (bass < 250 Hz, mid < 4 kHz, treble above). */
export function rangeEnergies(data: ArrayLike<number>, sampleRate: number, binCount: number): Energies {
  const binHz = sampleRate / 2 / binCount;
  const avg = (fromHz: number, toHz: number) => {
    const a = Math.max(1, Math.floor(fromHz / binHz));
    const b = Math.min(binCount, Math.max(a + 1, Math.ceil(toHz / binHz)));
    let s = 0;
    for (let i = a; i < b; i++) s += data[i] ?? 0;
    return s / (b - a) / 255;
  };
  return { bass: avg(20, 250), mid: avg(250, 4000), treble: avg(4000, 16000) };
}

/**
 * Real-time beat detector on the bass energy: a beat is a frame that is clearly louder than the
 * recent average (about one second of history) and comes after a short refractory period.
 */
export class BeatDetector {
  private history: number[] = [];
  private cooldown = 0;

  constructor(
    private readonly size = 43,
    private readonly threshold = 1.35,
    private readonly minEnergy = 0.12,
    private readonly refractoryS = 0.18,
  ) {}

  /** Feeds one frame; returns true when this frame is a beat. */
  push(energy: number, dt: number): boolean {
    const h = this.history;
    const avg = h.length ? h.reduce((a, b) => a + b, 0) / h.length : energy;
    h.push(energy);
    if (h.length > this.size) h.shift();
    this.cooldown = Math.max(0, this.cooldown - dt);
    const full = h.length >= Math.min(8, this.size);
    if (full && this.cooldown === 0 && energy > this.minEnergy && energy > avg * this.threshold) {
      this.cooldown = this.refractoryS;
      return true;
    }
    return false;
  }

  reset(): void {
    this.history = [];
    this.cooldown = 0;
  }
}
