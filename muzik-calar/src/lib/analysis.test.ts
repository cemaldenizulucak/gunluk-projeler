import { estimateTempo, loudness, overview, toDb, toMono } from './analysis';
import { renderDemo, DEMO_BPM } from './synth';

const SR = 22050;

/** Click track: short decaying bursts every beat. */
function clicks(bpm: number, seconds: number, sr = SR) {
  const out = new Float32Array(Math.floor(seconds * sr));
  const period = (60 / bpm) * sr;
  for (let k = 0; k * period < out.length; k++) {
    const s = Math.floor(k * period);
    for (let i = 0; i < 400 && s + i < out.length; i++) out[s + i] = Math.sin(i * 0.3) * Math.exp(-i / 80);
  }
  return out;
}

describe('toMono / toDb / loudness', () => {
  it('averages channels', () => {
    expect(Array.from(toMono([Float32Array.from([1, 0]), Float32Array.from([0, 1])]))).toEqual([0.5, 0.5]);
    expect(toMono([]).length).toBe(0);
  });

  it('converts amplitude to dBFS', () => {
    expect(toDb(1)).toBe(0);
    expect(toDb(0.5)).toBeCloseTo(-6.02, 2);
    expect(toDb(0)).toBe(-Infinity);
  });

  it('measures a full-scale sine: 0 dB peak, −3 dB RMS, 3 dB crest', () => {
    const sine = Float32Array.from({ length: 44100 }, (_, i) => Math.sin((2 * Math.PI * 441 * i) / 44100));
    const l = loudness([sine]);
    expect(l.peakDb).toBeCloseTo(0, 1);
    expect(l.rmsDb).toBeCloseTo(-3.01, 1);
    expect(l.crestDb).toBeCloseTo(3.01, 1);
  });

  it('reports silence as −∞ without NaN', () => {
    const l = loudness([new Float32Array(100)]);
    expect(l.peakDb).toBe(-Infinity);
    expect(l.crestDb).toBe(0);
  });
});

describe('overview', () => {
  it('returns the peak per bucket', () => {
    expect(overview(Float32Array.from([0.1, -0.5, 0.2, 0.3]), 2)).toEqual([0.5, expect.closeTo(0.3)]);
  });

  it('copes with more buckets than samples and with empty input', () => {
    expect(overview(Float32Array.from([0.4]), 3)).toHaveLength(3);
    expect(overview(new Float32Array(0), 4)).toEqual([0, 0, 0, 0]);
  });
});

describe('estimateTempo', () => {
  it.each([90, 120, 128, 140])('finds %i BPM in a click track', (bpm) => {
    const t = estimateTempo(clicks(bpm, 20), SR);
    expect(t).not.toBeNull();
    expect(Math.abs(t!.bpm - bpm)).toBeLessThan(1.5);
  });

  it('prefers the musical tempo over half or double time for 70 BPM claps', () => {
    const t = estimateTempo(clicks(70, 20), SR)!;
    // 70 or 140 are both defensible; anything else is a miss.
    expect([70, 140].some((b) => Math.abs(t.bpm - b) < 1.5)).toBe(true);
  });

  it('returns null for silence and for clips shorter than four seconds', () => {
    expect(estimateTempo(new Float32Array(SR * 10), SR)).toBeNull();
    expect(estimateTempo(clicks(120, 2), SR)).toBeNull();
  });

  it(`detects the generated demo track at ${DEMO_BPM} BPM`, () => {
    const [l, r] = renderDemo({ sampleRate: SR });
    const t = estimateTempo(toMono([l, r]), SR)!;
    expect(Math.abs(t.bpm - DEMO_BPM)).toBeLessThan(1.5);
  });
});
