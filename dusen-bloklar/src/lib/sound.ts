import type { GameEvent } from '../engine/game';

type Tone = { from: number; to?: number; at?: number; length: number; wave: OscillatorType; gain: number };

export function tonesFor(event: GameEvent): Tone[] {
  switch (event.type) {
    case 'rotate':
      return [{ from: 420, length: 0.03, wave: 'triangle', gain: 0.05 }];
    case 'lock':
      return [{ from: 130, to: 70, length: 0.08, wave: 'triangle', gain: 0.22 }];
    case 'clear':
      // Longer chains and bigger clears climb higher.
      return Array.from({ length: Math.min(event.layers, 4) + 1 }, (_, i) => ({
        from: 330 * 2 ** ((i * 4 + (event.chain - 1) * 3) / 12), at: i * 0.055, length: 0.14, wave: 'sine' as const, gain: 0.16,
      }));
    case 'bore':
      return [{ from: 90, to: 260, length: 0.28, wave: 'sawtooth', gain: 0.08 }];
    case 'drillReady':
      return [880, 1320].map((from, i) => ({ from, at: 0.1 + i * 0.07, length: 0.12, wave: 'sine' as const, gain: 0.09 }));
    case 'levelUp':
      return [523, 659, 784].map((from, i) => ({ from, at: 0.15 + i * 0.08, length: 0.14, wave: 'triangle' as const, gain: 0.12 }));
    case 'won':
      return [523, 659, 784, 1047].map((from, i) => ({ from, at: i * 0.11, length: 0.25, wave: 'triangle' as const, gain: 0.15 }));
    case 'over':
      return [{ from: 300, to: 60, length: 0.7, wave: 'triangle', gain: 0.18 }];
  }
}

let context: AudioContext | null = null;

/** Synthesised effects: no audio files. The context is created on first use, after a user gesture. */
export function playEvent(event: GameEvent): void {
  if (typeof AudioContext === 'undefined') return;
  context ??= new AudioContext();
  if (context.state === 'suspended') void context.resume();
  for (const { from, to = from, at = 0, length, wave, gain } of tonesFor(event)) {
    const start = context.currentTime + at;
    const oscillator = context.createOscillator();
    const volume = context.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + length);
    volume.gain.setValueAtTime(gain, start);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + length);
    oscillator.connect(volume).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + length);
  }
}
