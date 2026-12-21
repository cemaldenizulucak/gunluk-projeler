/**
 * Offline analysis of a decoded track (runs once when a file is added): loudness, a small
 * waveform overview for the seek bar, and a tempo estimate.
 */

/** Down-mixes any number of channels to mono by averaging. */
export function toMono(channels: Float32Array[]): Float32Array {
  const first = channels[0];
  if (!first) return new Float32Array(0);
  if (channels.length === 1) return first;
  const out = new Float32Array(first.length);
  for (const ch of channels) for (let i = 0; i < out.length; i++) out[i]! += (ch[i] ?? 0) / channels.length;
  return out;
}

export const toDb = (amp: number) => (amp > 0 ? 20 * Math.log10(amp) : -Infinity);

export interface Loudness {
  /** Sample peak in dBFS (0 = full scale). */
  peakDb: number;
  /** RMS level in dBFS. */
  rmsDb: number;
  /** Peak-to-RMS ratio in dB: high = dynamic, low = heavily compressed. */
  crestDb: number;
}

export function loudness(channels: Float32Array[]): Loudness {
  let peak = 0;
  let sq = 0;
  let n = 0;
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) {
      const v = ch[i]!;
      const a = v < 0 ? -v : v;
      if (a > peak) peak = a;
      sq += v * v;
    }
    n += ch.length;
  }
  const rms = n ? Math.sqrt(sq / n) : 0;
  const peakDb = toDb(peak);
  const rmsDb = toDb(rms);
  return { peakDb, rmsDb, crestDb: Number.isFinite(peakDb) && Number.isFinite(rmsDb) ? peakDb - rmsDb : 0 };
}

/** Peak absolute amplitude per bucket (0–1), for drawing the track overview behind the seek bar. */
export function overview(samples: Float32Array, buckets: number): number[] {
  const out: number[] = new Array(buckets).fill(0);
  if (!samples.length || buckets < 1) return out;
  const size = samples.length / buckets;
  for (let b = 0; b < buckets; b++) {
    const from = Math.floor(b * size);
    const to = Math.max(from + 1, Math.floor((b + 1) * size));
    let m = 0;
    for (let i = from; i < to && i < samples.length; i++) {
      const a = Math.abs(samples[i]!);
      if (a > m) m = a;
    }
    out[b] = Math.min(1, m);
  }
  return out;
}

export interface Tempo {
  bpm: number;
  /** 0–1: how strongly the winning period stands out. */
  confidence: number;
}

/**
 * Tempo estimate from an onset-strength envelope and its autocorrelation.
 *
 * 1. Energy in short hops (≈4 ms) → log-compressed → positive differences = "something started".
 * 2. Smooth it slightly, then autocorrelate the onset curve over lags for 60–200 BPM. Repeating beats line up with
 *    themselves one period later, so the best lag is the beat period.
 * 3. A gentle preference around 120 BPM (a log-Gaussian weight) stops it picking double or half
 *    tempo, the classic failure of plain autocorrelation; parabolic interpolation refines the lag.
 *
 * Analyses at most `maxSeconds` from the middle of the track. Returns null for silence or clips
 * too short to tell.
 */
export function estimateTempo(samples: Float32Array, sampleRate: number, maxSeconds = 45): Tempo | null {
  const hop = Math.max(1, Math.round(sampleRate / 250));
  const fps = sampleRate / hop;
  const maxLen = Math.floor(maxSeconds * sampleRate);
  const startAt = samples.length > maxLen ? Math.floor((samples.length - maxLen) / 2) : 0;
  const len = Math.min(samples.length, maxLen);
  const frames = Math.floor(len / hop);
  if (frames < fps * 4) return null; // need a few seconds

  const env = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let e = 0;
    const base = startAt + f * hop;
    for (let i = 0; i < hop; i++) {
      const v = samples[base + i]!;
      e += v * v;
    }
    env[f] = Math.log1p(1000 * (e / hop));
  }
  const onset = new Float32Array(frames);
  let mean = 0;
  for (let f = 1; f < frames; f++) {
    const d = env[f]! - env[f - 1]!;
    onset[f] = d > 0 ? d : 0;
    mean += onset[f]!;
  }
  mean /= frames;
  // Light triangular smoothing: a beat whose period is not a whole number of frames lands on
  // neighbouring frames, which would otherwise weaken its autocorrelation peak.
  const smooth = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let s = 0;
    for (let k = -2; k <= 2; k++) s += (onset[f + k] ?? mean) * (3 - Math.abs(k));
    smooth[f] = s / 9 - mean;
  }
  onset.set(smooth);

  let zero = 0;
  for (let f = 0; f < frames; f++) zero += onset[f]! * onset[f]!;
  if (zero < 1e-6) return null;

  const minLag = Math.floor((60 * fps) / 200);
  const maxLag = Math.ceil((60 * fps) / 60);
  const ac = new Float32Array(maxLag + 2);
  for (let lag = minLag - 1; lag <= maxLag + 1; lag++) {
    let s = 0;
    for (let f = 0; f + lag < frames; f++) s += onset[f]! * onset[f + lag]!;
    ac[lag] = s / (frames - lag);
  }

  let best = -1;
  let bestScore = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const bpm = (60 * fps) / lag;
    const w = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 0.9, 2));
    const score = ac[lag]! * w;
    if (score > bestScore) {
      bestScore = score;
      best = lag;
    }
  }
  if (best < 0 || ac[best]! <= 0) return null;

  // Parabolic interpolation around the winning lag for sub-frame precision.
  const y0 = ac[best - 1]!;
  const y1 = ac[best]!;
  const y2 = ac[best + 1]!;
  const denom = y0 - 2 * y1 + y2;
  const shift = denom !== 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (y0 - y2)) / denom)) : 0;
  const bpm = (60 * fps) / (best + shift);
  const confidence = Math.max(0, Math.min(1, y1 / (zero / frames)));
  return { bpm: Math.round(bpm * 10) / 10, confidence };
}
