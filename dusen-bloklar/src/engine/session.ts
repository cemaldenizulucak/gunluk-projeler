import { Controls } from './controls';
import { createGame, FPS, isFinished, step, type GameEvent, type GameState, type Mode, type QueuedPiece } from './game';
import { encodeInputs, REPLAY_VERSION, ReplayReader, type Replay, type TimedInput } from './replay';

export type Status = 'idle' | 'playing' | 'paused' | 'finished';

export interface Result {
  mode: Mode;
  won: boolean;
  score: number;
  layers: number;
  frames: number;
  bestChain: number;
  replay: Replay;
}

/** The part of the game React shows. Changes a few times a second, not 60. */
export interface Snapshot {
  status: Status;
  replaying: boolean;
  speed: number;
  mode: Mode;
  seed: string;
  score: number;
  layers: number;
  level: number;
  crystals: number;
  drills: number;
  seconds: number;
  queue: readonly QueuedPiece[];
}

/** After a stall, drop time instead of fast-forwarding the game. */
const MAX_CATCH_UP = 6;

/** Owns one run (live or replayed) and exposes it as an external store for React. */
export class GameSession {
  readonly controls = new Controls();
  onEvents: (events: readonly GameEvent[]) => void = () => {};
  onFinish: (result: Result) => void = () => {};

  state: GameState;
  private seed = '';
  private status: Status = 'idle';
  private speed = 1;
  private reader: ReplayReader | null = null;
  private recorded: TimedInput[] = [];
  private carry = 0;
  private listeners = new Set<() => void>();
  private snapshot: Snapshot;

  constructor() {
    this.state = createGame('marathon', '');
    this.snapshot = this.build();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getSnapshot = (): Snapshot => this.snapshot;

  start(mode: Mode, seed: string): void {
    this.begin(mode, seed, null);
  }

  watch(replay: Replay): void {
    this.begin(replay.mode, replay.seed, new ReplayReader(replay));
  }

  pause(): void {
    if (this.status !== 'playing') return;
    this.status = 'paused';
    this.controls.clear();
    this.publish();
  }

  resume(): void {
    if (this.status !== 'paused') return;
    this.status = 'playing';
    this.carry = 0;
    this.publish();
  }

  /** Back to the start screen. */
  quit(): void {
    this.status = 'idle';
    this.reader = null;
    this.publish();
  }

  setSpeed(speed: number): void {
    this.speed = speed;
    this.publish();
  }

  /** Converts elapsed real time into whole game frames. */
  advance(ms: number): void {
    if (this.status !== 'playing') return;
    const speed = this.reader ? this.speed : 1;
    this.carry = Math.min(this.carry + (ms * FPS * speed) / 1000, MAX_CATCH_UP * speed);
    // The epsilon keeps 1000/60 ms from landing just below one frame.
    while (this.carry > 1 - 1e-6 && this.status === 'playing') {
      this.carry -= 1;
      this.tick();
    }
    this.publish();
  }

  private begin(mode: Mode, seed: string, reader: ReplayReader | null): void {
    this.state = createGame(mode, seed);
    this.seed = seed;
    this.reader = reader;
    this.recorded = [];
    this.speed = 1;
    this.carry = 0;
    this.controls.clear();
    this.status = 'playing';
    this.publish();
  }

  private tick(): void {
    const frame = this.state.frame;
    const inputs = this.reader ? this.reader.at(frame) : this.controls.poll();
    if (!this.reader) for (const input of inputs) this.recorded.push([frame, input]);
    this.state = step(this.state, inputs);
    if (this.state.events.length) this.onEvents(this.state.events);
    if (!isFinished(this.state)) return;

    this.status = 'finished';
    this.controls.clear();
    if (this.reader) return;
    const { mode, phase, score, layers, bestChain } = this.state;
    this.onFinish({
      mode, won: phase === 'won', score, layers, bestChain, frames: this.state.frame,
      replay: { version: REPLAY_VERSION, mode, seed: this.seed, inputs: encodeInputs(this.recorded) },
    });
  }

  private build(): Snapshot {
    const { mode, score, layers, level, crystals, drills, queue, frame } = this.state;
    return {
      status: this.status, replaying: this.reader !== null, speed: this.speed, mode, seed: this.seed,
      score, layers, level, crystals, drills, queue, seconds: Math.floor(frame / FPS),
    };
  }

  /** Only a visible change creates a new snapshot, so React skips the other frames. */
  private publish(): void {
    const next = this.build();
    const changed = (Object.keys(next) as (keyof Snapshot)[]).some((key) => next[key] !== this.snapshot[key]);
    if (!changed) return;
    this.snapshot = next;
    this.listeners.forEach((listener) => listener());
  }
}
