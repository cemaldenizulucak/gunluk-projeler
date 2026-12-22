import { DEMO_REPLAY } from '../lib/demo';
import { COLS, ROWS } from './board';
import { createGame, INPUTS, isFinished, step, type GameState, type Mode } from './game';
import { decodeInputs, encodeInputs, isReplay, REPLAY_VERSION, simulate, type TimedInput } from './replay';
import { hashSeed, nextRandom } from './rng';

/** Mashes random buttons until the run ends. */
function mash(mode: Mode, seed: string): { final: GameState; inputs: TimedInput[]; states: GameState[] } {
  let rng = hashSeed(`mash-${seed}`);
  let s = createGame(mode, seed);
  const inputs: TimedInput[] = [];
  const states: GameState[] = [];
  while (!isFinished(s) && s.frame < 100_000) {
    let value: number;
    [value, rng] = nextRandom(rng);
    const input = value < 0.2 ? INPUTS[Math.floor(value * 5 * INPUTS.length)] : undefined;
    if (input) inputs.push([s.frame, input]);
    s = step(s, input ? [input] : []);
    states.push(s);
  }
  return { final: s, inputs, states };
}

describe('input encoding', () => {
  it('round-trips, including several inputs in one frame', () => {
    const inputs: TimedInput[] = [[0, 'L'], [0, 'X'], [40, 'H'], [2000, 'D']];
    expect(encodeInputs(inputs)).toBe('LX14H1igD');
    expect(decodeInputs('LX14H1igD')).toEqual(inputs);
    expect(decodeInputs('')).toEqual([]);
  });
  it.each(['12', 'Q', '1L!', 'l'])('rejects %s', (text) => expect(decodeInputs(text)).toBeNull());
});

describe('determinism', () => {
  it.each(['one', 'two', 'three', 'four'])('replays a random run exactly (%s)', (seed) => {
    const { final, inputs, states } = mash('marathon', seed);
    expect(final.phase).toBe('over');
    expect(simulate({ version: REPLAY_VERSION, mode: 'marathon', seed, inputs: encodeInputs(inputs) })).toEqual(final);
    for (const s of states) {
      if (s.board.length !== COLS * ROWS || s.drills > 3 || s.crystals > 3) throw new Error('broken state');
    }
  });
  it('plays the bundled demo to a sprint win', () => {
    expect(isReplay(DEMO_REPLAY)).toBe(true);
    // If this fails after a rule change, record a new demo and bump REPLAY_VERSION.
    expect(simulate(DEMO_REPLAY)).toMatchObject({ phase: 'won', layers: 30 });
  });
  it('validates recordings from storage', () => {
    expect(isReplay({ ...DEMO_REPLAY, version: 0 })).toBe(false);
    expect(isReplay({ ...DEMO_REPLAY, inputs: '??' })).toBe(false);
    expect(isReplay(null)).toBe(false);
  });
});
