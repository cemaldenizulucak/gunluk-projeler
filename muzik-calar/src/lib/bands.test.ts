import { BeatDetector, createBands, measureBands, rangeEnergies, smoothInto, updatePeaks } from './bands';

describe('createBands', () => {
  const bands = createBands(1024, 44100, 64);

  it('makes the requested number of contiguous, non-empty bands', () => {
    expect(bands).toHaveLength(64);
    bands.forEach((b, i) => {
      expect(b.end).toBeGreaterThan(b.start);
      if (i > 0) expect(b.start).toBe(bands[i - 1]!.end);
    });
  });

  it('skips the DC bin and stays inside the FFT', () => {
    expect(bands[0]!.start).toBeGreaterThanOrEqual(1);
    expect(bands.at(-1)!.end).toBeLessThanOrEqual(1024);
  });

  it('is log-spaced: low bands are narrow, high bands are wide', () => {
    const width = (i: number) => bands[i]!.end - bands[i]!.start;
    expect(width(63)).toBeGreaterThan(width(10) * 10);
    expect(bands[0]!.hz).toBeLessThan(80);
    expect(bands[63]!.hz).toBeGreaterThan(10000);
  });

  it('still returns non-empty bands when asked for more bands than bins allow at the low end', () => {
    const tight = createBands(64, 44100, 48);
    expect(tight).toHaveLength(48);
    expect(tight.every((b) => b.end > b.start)).toBe(true);
    expect(tight.at(-1)!.end).toBeLessThanOrEqual(64);
  });

  it('handles empty input', () => {
    expect(createBands(0, 44100, 32)).toEqual([]);
    expect(createBands(1024, 44100, 0)).toEqual([]);
  });
});

describe('measureBands', () => {
  it('maps byte data to 0–1 per band and applies gain with a ceiling', () => {
    const bands = [
      { start: 0, end: 2, hz: 0 },
      { start: 2, end: 4, hz: 0 },
    ];
    const data = Uint8Array.from([255, 255, 0, 51]);
    const out = measureBands(data, bands, new Float32Array(2));
    expect(out[0]).toBeCloseTo(1);
    // mean 25.5, max 51 → (15.3 + 20.4)/255 = 0.14
    expect(out[1]).toBeCloseTo(0.14, 2);
    expect(measureBands(data, bands, new Float32Array(2), 3)[0]).toBe(1);
  });
});

describe('smoothInto', () => {
  it('rises faster than it falls', () => {
    const up = smoothInto(Float32Array.from([0]), Float32Array.from([1]), 0.8);
    const down = smoothInto(Float32Array.from([1]), Float32Array.from([0]), 0.8);
    expect(up[0]).toBeGreaterThan(0.7); // attack 0.28 → 0.72
    expect(down[0]).toBeCloseTo(0.8); // release keeps 80 %
  });

  it('with smoothing 0 copies the target', () => {
    expect(Array.from(smoothInto(Float32Array.from([0.2, 0.9]), Float32Array.from([0.5, 0.1]), 0))).toEqual([0.5, 0.10000000149011612]);
  });
});

describe('updatePeaks', () => {
  it('jumps up, holds, then falls but never below the current value', () => {
    const peaks = new Float32Array(1);
    const holds = new Float32Array(1);
    updatePeaks(peaks, holds, Float32Array.from([0.9]), 0.016);
    expect(peaks[0]).toBeCloseTo(0.9);
    updatePeaks(peaks, holds, Float32Array.from([0.1]), 0.2); // still holding
    expect(peaks[0]).toBeCloseTo(0.9);
    updatePeaks(peaks, holds, Float32Array.from([0.1]), 0.2); // hold runs out
    updatePeaks(peaks, holds, Float32Array.from([0.1]), 0.5); // falls 0.45
    expect(peaks[0]).toBeCloseTo(0.45, 2);
    updatePeaks(peaks, holds, Float32Array.from([0.4]), 1);
    expect(peaks[0]).toBeCloseTo(0.4);
  });
});

describe('rangeEnergies', () => {
  it('splits bass, mid and treble by frequency', () => {
    const data = new Uint8Array(1024);
    // bin width ≈ 21.5 Hz: bins 1–10 are below 250 Hz
    for (let i = 1; i < 11; i++) data[i] = 255;
    const e = rangeEnergies(data, 44100, 1024);
    expect(e.bass).toBeGreaterThan(0.9);
    expect(e.mid).toBe(0);
    expect(e.treble).toBe(0);
  });
});

describe('BeatDetector', () => {
  it('fires on clear energy spikes and respects the refractory period', () => {
    const d = new BeatDetector();
    const beats: number[] = [];
    for (let f = 0; f < 240; f++) {
      const spike = f % 30 === 0 && f > 0;
      if (d.push(spike ? 0.8 : 0.2, 1 / 60)) beats.push(f);
    }
    expect(beats).toEqual([30, 60, 90, 120, 150, 180, 210]);
  });

  it('ignores near-silence', () => {
    const d = new BeatDetector();
    let any = false;
    for (let f = 0; f < 100; f++) any ||= d.push(f % 20 === 0 ? 0.08 : 0.01, 1 / 60);
    expect(any).toBe(false);
  });
});
