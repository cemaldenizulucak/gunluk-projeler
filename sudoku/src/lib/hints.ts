import { PEERS, UNITS, bit, candidates, colOf, digits, rowOf, type Grid } from './sudoku';

export type HintKind = 'mistake' | 'naked-single' | 'hidden-single' | 'reveal';

export interface Hint {
  kind: HintKind;
  cell: number;
  value: number;
  message: string;
}

const where = (i: number) => `row ${rowOf(i) + 1}, column ${colOf(i) + 1}`;
const UNIT_NAME = ['row', 'column', 'box'] as const;

/**
 * Finds the most useful next step, the way a person would explain it:
 * 1. fix a wrong digit first, 2. a cell where only one digit fits, 3. a digit that fits in only
 * one place of a row/column/box, 4. otherwise reveal the selected (or first empty) cell.
 */
export function findHint(values: Grid, solution: Grid, selected: number | null): Hint | null {
  const wrong = values.findIndex((v, i) => v !== 0 && v !== solution[i]);
  if (wrong >= 0) {
    return { kind: 'mistake', cell: wrong, value: solution[wrong]!, message: `The ${values[wrong]} at ${where(wrong)} is not right.` };
  }

  // Prefer a hint near where the player is looking: try the selected cell's peers first.
  const order = Array.from({ length: 81 }, (_, i) => i);
  if (selected !== null) order.sort((a, b) => near(b, selected) - near(a, selected));

  for (const i of order) {
    if (values[i]) continue;
    const free = candidates(values, i);
    const only = digits(free);
    if (only.length === 1) {
      return {
        kind: 'naked-single',
        cell: i,
        value: only[0]!,
        message: `Only ${only[0]} fits at ${where(i)}: every other digit is already in its row, column or box.`,
      };
    }
  }

  for (let u = 0; u < UNITS.length; u++) {
    const unit = UNITS[u]!;
    for (let n = 1; n <= 9; n++) {
      if (unit.some((i) => values[i] === n)) continue;
      const spots = unit.filter((i) => !values[i] && candidates(values, i) & bit(n));
      if (spots.length === 1) {
        const i = spots[0]!;
        const kind = UNIT_NAME[Math.floor(u / 9)]!;
        return {
          kind: 'hidden-single',
          cell: i,
          value: n,
          message: `In this ${kind}, ${n} can only go at ${where(i)}.`,
        };
      }
    }
  }

  const target = selected !== null && !values[selected] ? selected : values.findIndex((v) => v === 0);
  if (target < 0) return null;
  return { kind: 'reveal', cell: target, value: solution[target]!, message: `No simple step left here, so ${where(target)} was revealed.` };
}

function near(i: number, selected: number): number {
  if (i === selected) return 2;
  return PEERS[selected]!.includes(i) ? 1 : 0;
}
