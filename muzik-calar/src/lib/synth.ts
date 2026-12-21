/**
 * An original demo track, synthesised from code so the app works before you pick a file and the
 * repository ships no third-party audio. Four-on-the-floor kick, claps, off-beat hats, a bass line,
 * pad chords and (in the second half) an arpeggio, rendered additively into two Float32Arrays.
 * Deterministic: the same arguments always produce the same samples.
 */

export interface DemoOptions {
  sampleRate: number;
  bpm?: number;
  bars?: number;
}

export const DEMO_BPM = 112;
export const DEMO_NAME = 'Night Shift (demo, generated in your browser)';

/** Small seeded PRNG (mulberry32) for the noise in hats and claps. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const midiHz = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

// i–VI–III–VII in A minor, as MIDI roots and triads.
const CHORDS = [
  { root: 45, notes: [57, 60, 64] }, // Am
  { root: 41, notes: [53, 57, 60] }, // F
  { root: 48, notes: [55, 60, 64] }, // C
  { root: 43, notes: [55, 59, 62] }, // G
];

export function renderDemo({ sampleRate, bpm = DEMO_BPM, bars = 16 }: DemoOptions): [Float32Array, Float32Array] {
  const beat = 60 / bpm;
  const total = Math.ceil(bars * 4 * beat * sampleRate) + Math.ceil(sampleRate * 0.5);
  const L = new Float32Array(total);
  const R = new Float32Array(total);
  const rand = rng(7);
  const TAU = Math.PI * 2;

  const add = (t0: number, dur: number, gainL: number, gainR: number, fn: (t: number, i: number) => number) => {
    const start = Math.floor(t0 * sampleRate);
    const n = Math.min(Math.floor(dur * sampleRate), total - start);
    for (let i = 0; i < n; i++) {
      const v = fn(i / sampleRate, i);
      L[start + i]! += v * gainL;
      R[start + i]! += v * gainR;
    }
  };

  for (let bar = 0; bar < bars; bar++) {
    const chord = CHORDS[bar % CHORDS.length]!;
    const barT = bar * 4 * beat;
    const intro = bar < 2;
    const second = bar >= bars / 2;

    // Pad: three detuned sines per note with a slow swell, panned slightly apart.
    chord.notes.forEach((note, k) => {
      const f = midiHz(note);
      const pan = (k - 1) * 0.3;
      add(barT, 4 * beat, 0.07 * (1 - pan), 0.07 * (1 + pan), (t) => {
        const env = Math.min(1, t / 0.6) * Math.min(1, (4 * beat - t) / 0.3);
        return env * (Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 1.004 * t) + 0.25 * Math.sin(TAU * f * 2 * t));
      });
    });

    for (let b = 0; b < 4; b++) {
      const t = barT + b * beat;
      if (!intro) {
        // Kick: pitch sweep 130 → 45 Hz with a fast decay.
        let phase = 0;
        add(t, 0.4, 0.9, 0.9, (tt) => {
          const f = 45 + 85 * Math.exp(-tt * 28);
          phase += (TAU * f) / sampleRate;
          return Math.sin(phase) * Math.exp(-tt * 7);
        });
      }
      if (!intro && (b === 1 || b === 3)) {
        // Clap: filtered noise burst plus a short body tone.
        add(t, 0.22, 0.32, 0.36, (tt) => (rand() * 2 - 1) * Math.exp(-tt * 22) + 0.3 * Math.sin(TAU * 190 * tt) * Math.exp(-tt * 30));
      }
      // Off-beat hat: differentiated noise (cheap high-pass).
      let last = 0;
      add(t + beat / 2, 0.06, 0.16, 0.12, (tt) => {
        const n = rand() * 2 - 1;
        const hp = n - last;
        last = n;
        return hp * Math.exp(-tt * 70);
      });
      // Bass: root on every eighth, octave jump on the off-beat, 4 harmonics of a saw.
      for (let e = 0; e < 2; e++) {
        const f = midiHz(chord.root - 12 + (e === 1 ? 12 : 0));
        add(t + (e * beat) / 2, beat / 2, 0.22, 0.22, (tt) => {
          const env = Math.min(1, tt / 0.005) * Math.exp(-tt * 5);
          let s = 0;
          for (let h = 1; h <= 4; h++) s += Math.sin(TAU * f * h * tt) / h;
          return env * s;
        });
      }
      // Arpeggio in the second half: triangle-ish 16th notes cycling the chord an octave up.
      if (second) {
        for (let s = 0; s < 4; s++) {
          const note = chord.notes[(b * 4 + s) % 3]! + 12;
          const f = midiHz(note);
          const pan = s % 2 ? 0.7 : 1.3;
          add(t + (s * beat) / 4, beat / 4, 0.06 * pan, 0.06 * (2 - pan), (tt) => {
            const ph = (f * tt) % 1;
            return (4 * Math.abs(ph - 0.5) - 1) * Math.exp(-tt * 14);
          });
        }
      }
    }
  }

  // Normalise to −1 dBFS with a soft clip so nothing wraps.
  let peak = 0;
  for (let i = 0; i < total; i++) peak = Math.max(peak, Math.abs(L[i]!), Math.abs(R[i]!));
  const g = peak > 0 ? 1.2 / peak : 1;
  const ceiling = Math.pow(10, -1 / 20);
  for (let i = 0; i < total; i++) {
    L[i] = Math.tanh(L[i]! * g) * ceiling;
    R[i] = Math.tanh(R[i]! * g) * ceiling;
  }
  return [L, R];
}
