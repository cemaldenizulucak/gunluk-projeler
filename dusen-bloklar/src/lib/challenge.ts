import { MODES, type Mode } from '../engine/game';

/** A challenge link carries the mode and seed, so a friend gets exactly the same rocks. */
export interface Challenge {
  mode: Mode;
  seed: string;
}

const SEED = /^[a-z0-9-]{1,24}$/;

export function parseChallenge(hash: string): Challenge | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const mode = params.get('mode') as Mode;
  const seed = params.get('seed') ?? '';
  return MODES.includes(mode) && SEED.test(seed) ? { mode, seed } : null;
}

export function challengeLink({ mode, seed }: Challenge, base = location.href): string {
  const url = new URL(base);
  url.hash = new URLSearchParams({ mode, seed }).toString();
  return url.toString();
}

export function randomSeed(): string {
  const [value] = crypto.getRandomValues(new Uint32Array(1));
  return value!.toString(36);
}
