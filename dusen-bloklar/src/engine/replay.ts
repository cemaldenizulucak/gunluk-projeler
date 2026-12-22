import { createGame, INPUTS, isFinished, MODES, step, type GameState, type Input, type Mode } from './game';

/** Bump when a rule change would make old recordings play out differently. */
export const REPLAY_VERSION = 1;

/** Seed + timed inputs is the whole recording: the engine recomputes everything else. */
export interface Replay {
  version: number;
  mode: Mode;
  seed: string;
  inputs: string;
}

export type TimedInput = readonly [frame: number, input: Input];

/** "12L3R" style: base-36 frame delta (omitted when 0), then the input's letter. */
export function encodeInputs(inputs: readonly TimedInput[]): string {
  let last = 0;
  return inputs
    .map(([frame, input]) => {
      const delta = frame - last;
      last = frame;
      return (delta ? delta.toString(36) : '') + input;
    })
    .join('');
}

const FORMAT = new RegExp(`^(?:[0-9a-z]*[${INPUTS.join('')}])*$`);

export function decodeInputs(text: string): TimedInput[] | null {
  if (!FORMAT.test(text)) return null;
  let frame = 0;
  return [...text.matchAll(/([0-9a-z]*)([A-Z])/g)].map(([, delta, input]) => {
    frame += delta ? parseInt(delta, 36) : 0;
    return [frame, input as Input] as const;
  });
}

export function isReplay(value: unknown): value is Replay {
  if (typeof value !== 'object' || value === null) return false;
  const r = value as Record<string, unknown>;
  return (
    r.version === REPLAY_VERSION && MODES.includes(r.mode as Mode) && typeof r.seed === 'string' &&
    typeof r.inputs === 'string' && FORMAT.test(r.inputs)
  );
}

/** Feeds recorded inputs back frame by frame. */
export class ReplayReader {
  private index = 0;
  private readonly inputs: TimedInput[];

  constructor(replay: Replay) {
    this.inputs = decodeInputs(replay.inputs) ?? [];
  }

  at(frame: number): Input[] {
    const out: Input[] = [];
    while (this.index < this.inputs.length && this.inputs[this.index]![0] <= frame) {
      out.push(this.inputs[this.index++]![1]);
    }
    return out;
  }
}

/** Runs a recording to its end without drawing anything. */
export function simulate(replay: Replay, maxFrames = 60 * 60 * 120): GameState {
  const reader = new ReplayReader(replay);
  let state = createGame(replay.mode, replay.seed);
  while (!isFinished(state) && state.frame < maxFrames) state = step(state, reader.at(state.frame));
  return state;
}
