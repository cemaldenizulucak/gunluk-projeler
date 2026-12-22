import type { Input } from './game';

/** Frames before a held direction starts repeating, then frames between repeats. */
export const REPEAT_DELAY = 10;
export const REPEAT_EVERY = 2;

/**
 * Turns press/release from keys or touch buttons into per-frame inputs. Repeating is counted in
 * game frames, so it does not depend on the operating system's keyboard settings.
 */
export class Controls {
  private queue: Input[] = [];
  private held: { input: 'L' | 'R'; frames: number }[] = [];
  private soft: number | null = null;

  press(input: Input): void {
    if (input === 'L' || input === 'R') {
      if (this.held.some((h) => h.input === input)) return;
      this.held.push({ input, frames: 0 });
    } else if (input === 'S') {
      if (this.soft !== null) return;
      this.soft = 0;
    }
    this.queue.push(input);
  }

  release(input: Input): void {
    if (input === 'S') this.soft = null;
    this.held = this.held.filter((h) => h.input !== input);
  }

  clear(): void {
    this.queue = [];
    this.held = [];
    this.soft = null;
  }

  /** Call once per game frame. */
  poll(): Input[] {
    const out = this.queue;
    this.queue = [];
    // The most recently pressed direction wins when both are held.
    const active = this.held.at(-1);
    if (active) {
      const over = active.frames++ - REPEAT_DELAY;
      if (over >= 0 && over % REPEAT_EVERY === 0) out.push(active.input);
    }
    if (this.soft !== null && this.soft++ > 0 && this.soft % REPEAT_EVERY === 1) out.push('S');
    return out;
  }
}
