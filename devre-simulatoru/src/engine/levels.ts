import type { Gate } from './circuit';

/** A signal is off, on, or not known yet. */
export type Level = 0 | 1 | 2;
export const OFF = 0;
export const ON = 1;
export const UNKNOWN = 2;

export const levelWord = (level: Level) => (level === ON ? 'on' : level === OFF ? 'off' : 'unknown');

const invert = (level: Level): Level => (level === UNKNOWN ? UNKNOWN : level === ON ? OFF : ON);

/** One input at the deciding level settles the gate, whatever the others are, even when they are unknown. */
function decided(levels: readonly Level[], deciding: Level): Level {
  if (levels.includes(deciding)) return deciding;
  return levels.includes(UNKNOWN) ? UNKNOWN : invert(deciding);
}

function parity(levels: readonly Level[]): Level {
  if (levels.includes(UNKNOWN)) return UNKNOWN;
  return levels.filter((level) => level === ON).length % 2 === 1 ? ON : OFF;
}

export function evaluate(gate: Gate, levels: readonly Level[]): Level {
  switch (gate) {
    case 'and':
      return decided(levels, OFF);
    case 'nand':
      return invert(decided(levels, OFF));
    case 'or':
      return decided(levels, ON);
    case 'nor':
      return invert(decided(levels, ON));
    case 'xor':
      return parity(levels);
    case 'xnor':
      return invert(parity(levels));
    case 'not':
      return invert(levels[0]!);
    case 'delay':
      return levels[0]!;
  }
}

/** The input level that decides the gate alone, if it has one. */
export const decidingLevel = (gate: Gate): Level | null => (gate === 'and' || gate === 'nand' ? OFF : gate === 'or' || gate === 'nor' ? ON : null);

/** Reads signals as 1, 2, 4, 8 and gives one digit from 0 to F. Null while one of them is unknown. */
export function readNumber(levels: readonly Level[]): string | null {
  if (levels.includes(UNKNOWN)) return null;
  return levels
    .reduce<number>((sum, level, i) => sum + level * 2 ** i, 0)
    .toString(16)
    .toUpperCase();
}
