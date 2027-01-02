import { MAIN, partsInside, type Circuit, type Design } from '../engine/circuit';
import { build } from './build';
import { LIBRARY } from './library';

export interface Example {
  id: string;
  title: string;
  /** What to look for. */
  text: string;
  design: Design;
  /** Switches that flip once the circuit has come to rest, so there is something to see. */
  flip: string[];
  /** Ticks per second. */
  speed: number;
}

function design(main: Circuit): Design {
  const all: Design = { circuits: { ...LIBRARY.circuits, [MAIN]: main } };
  return { circuits: Object.fromEntries([...partsInside(all, MAIN)].map((id) => [id, all.circuits[id]!])) };
}

const on = true;

const glitch = build(
  MAIN,
  'Selector with a glitch',
  [
    ['a', 'input', 0, 0, { name: 'A', on }],
    ['s', 'input', 0, 100, { name: 'S', on }],
    ['b', 'input', 0, 200, { name: 'B', on }],
    ['not', 'not', 130, 50],
    ['low', 'and', 270, 10],
    ['high', 'and', 270, 160],
    ['or', 'or', 410, 80],
    ['z', 'output', 550, 80, { name: 'Z' }],
  ],
  `a > low.0, s > not, not > low.1, s > high.0, b > high.1, low > or.0, high > or.1, or > z`,
);

const fixed = build(
  MAIN,
  'Selector without a glitch',
  [
    ['a', 'input', 0, 0, { name: 'A', on }],
    ['s', 'input', 0, 100, { name: 'S', on }],
    ['b', 'input', 0, 200, { name: 'B', on }],
    ['not', 'not', 130, 50],
    ['low', 'and', 270, 10],
    ['high', 'and', 270, 150],
    ['both', 'and', 270, 240],
    ['or', 'or', 410, 80, { inputs: 3 }],
    ['z', 'output', 550, 90, { name: 'Z' }],
  ],
  `a > low.0, s > not, not > low.1, s > high.0, b > high.1, a > both.0, b > both.1, low > or.0, high > or.1, both > or.2, or > z`,
);

const adder = build(
  MAIN,
  '4-bit adder',
  [
    ...[0, 1, 2, 3].flatMap((i): Parameters<typeof build>[2] => [
      [`a${i}`, 'input', 0, i * 180, { name: `A${2 ** i}`, on: i < 3 }],
      [`b${i}`, 'input', 0, i * 180 + 70, { name: `B${2 ** i}` }],
      [`f${i}`, i === 0 ? 'part:half-adder' : 'part:full-adder', 150 + i * 130, i * 180 + 20],
    ]),
    ['sum', 'digit', 800, 60, { name: 'Sum' }],
    ['carry', 'output', 800, 570, { name: '16' }],
  ],
  `a0 > f0.a, b0 > f0.b, a1 > f1.a, b1 > f1.b, a2 > f2.a, b2 > f2.b, a3 > f3.a, b3 > f3.b
   f0.carry > f1.c, f1.out > f2.c, f2.out > f3.c, f3.out > carry
   f0.sum > sum.0, f1.sum > sum.1, f2.sum > sum.2, f3.sum > sum.3`,
);

const counter = build(
  MAIN,
  '4-bit counter',
  [
    ['clock', 'clock', 0, 40, { name: 'Clock', half: 20 }],
    ['run', 'input', 0, 200, { name: 'Run' }],
    ...[0, 1, 2, 3].map((i): Parameters<typeof build>[2][number] => [`f${i}`, 'part:flip-flop', 150 + i * 170, 20]),
    ['count', 'digit', 860, 180, { name: 'Count' }],
  ],
  `clock > f0.clk, f0.n > f1.clk, f1.n > f2.clk, f2.n > f3.clk
   f0.n > f0.d, f1.n > f1.d, f2.n > f2.d, f3.n > f3.d
   run > f0.run, run > f1.run, run > f2.run, run > f3.run
   f0.q > count.0, f1.q > count.1, f2.q > count.2, f3.q > count.3`,
);

const ring = build(
  MAIN,
  'Ring that never rests',
  [
    ['go', 'input', 0, 60, { name: 'Go' }],
    ['nand', 'nand', 130, 50],
    ['one', 'not', 260, 50],
    ['two', 'not', 390, 50],
    ['z', 'output', 540, 50, { name: 'Z' }],
  ],
  `go > nand.1, two > nand.0, nand > one, one > two, two > z`,
);

export const EXAMPLES: Example[] = [
  { id: 'glitch', title: 'Selector with a glitch', text: 'S picks A or B. Both are on, so Z should stay on, but it drops out for a moment.', design: design(glitch), flip: ['s'], speed: 5 },
  { id: 'fixed', title: 'Selector without a glitch', text: 'One more gate holds Z while S changes over.', design: design(fixed), flip: ['s'], speed: 5 },
  { id: 'adder', title: '4-bit adder', text: '7 + 1: the carry travels from part to part, and the sum is wrong until it arrives.', design: design(adder), flip: ['b0'], speed: 5 },
  { id: 'memory', title: 'Set-reset memory', text: 'Two gates in a circle remember which switch was on last.', design: design({ ...LIBRARY.circuits.memory!, id: MAIN }), flip: ['s'], speed: 5 },
  { id: 'counter', title: '4-bit counter', text: 'Flip-flops made of NAND gates count clock ticks.', design: design(counter), flip: ['run'], speed: 15 },
  { id: 'ring', title: 'Ring that never rests', text: 'An odd number of inverting gates in a circle has no stable state.', design: design(ring), flip: ['go'], speed: 5 },
];
