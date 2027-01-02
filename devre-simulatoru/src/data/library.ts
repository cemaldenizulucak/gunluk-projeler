import type { Design } from '../engine/circuit';
import { build } from './build';

const selector = build(
  'selector',
  'Selector',
  [
    ['a', 'input', 0, 20, { name: 'A' }],
    ['s', 'input', 0, 110, { name: 'S' }],
    ['b', 'input', 0, 200, { name: 'B' }],
    ['not', 'not', 120, 60],
    ['low', 'and', 250, 30],
    ['high', 'and', 250, 170],
    ['or', 'or', 380, 100],
    ['z', 'output', 500, 100, { name: 'Z' }],
  ],
  `a > low.0, s > not, not > low.1, s > high.0, b > high.1, low > or.0, high > or.1, or > z`,
);

const halfAdder = build(
  'half-adder',
  'Half adder',
  [
    ['a', 'input', 0, 0, { name: 'A' }],
    ['b', 'input', 0, 100, { name: 'B' }],
    ['xor', 'xor', 160, 0],
    ['and', 'and', 160, 100],
    ['sum', 'output', 300, 0, { name: 'Sum' }],
    ['carry', 'output', 300, 100, { name: 'Carry' }],
  ],
  `a > xor.0, b > xor.1, a > and.0, b > and.1, xor > sum, and > carry`,
);

const fullAdder = build(
  'full-adder',
  'Full adder',
  [
    ['a', 'input', 0, 0, { name: 'A' }],
    ['b', 'input', 0, 80, { name: 'B' }],
    ['c', 'input', 0, 160, { name: 'In' }],
    ['one', 'part:half-adder', 130, 20],
    ['two', 'part:half-adder', 320, 20],
    ['or', 'or', 500, 120],
    ['sum', 'output', 640, 30, { name: 'Sum' }],
    ['out', 'output', 640, 120, { name: 'Out' }],
  ],
  `a > one.a, b > one.b, one.sum > two.a, c > two.b, two.sum > sum, two.carry > or.0, one.carry > or.1, or > out`,
);

const memory = build(
  'memory',
  'Set-reset memory',
  [
    ['r', 'input', 0, 0, { name: 'Reset' }],
    ['s', 'input', 0, 140, { name: 'Set' }],
    ['top', 'nor', 160, 10],
    ['bottom', 'nor', 160, 130],
    ['q', 'output', 300, 10, { name: 'Q' }],
    ['n', 'output', 300, 130, { name: 'not Q' }],
  ],
  `r > top.0, bottom > top.1, top > bottom.0, s > bottom.1, top > q, bottom > n`,
);

/** Edge-triggered: it copies D at the moment the clock turns on. Run off clears it. */
const flipFlop = build(
  'flip-flop',
  'Flip-flop',
  [
    ['d', 'input', 0, 340, { name: 'D' }],
    ['clk', 'input', 0, 430, { name: 'Clk' }],
    ['run', 'input', 0, 520, { name: 'Run' }],
    ['n1', 'nand', 180, 20],
    ['n2', 'nand', 180, 120, { inputs: 3 }],
    ['n3', 'nand', 180, 230, { inputs: 3 }],
    ['n4', 'nand', 180, 340, { inputs: 3 }],
    ['up', 'nand', 370, 110],
    ['down', 'nand', 370, 230, { inputs: 3 }],
    ['q', 'output', 520, 110, { name: 'Q' }],
    ['n', 'output', 520, 240, { name: 'not Q' }],
  ],
  `n4 > n1.0, n2 > n1.1
   n1 > n2.0, clk > n2.1, run > n2.2
   n2 > n3.0, clk > n3.1, n4 > n3.2
   n3 > n4.0, d > n4.1, run > n4.2
   n2 > up.0, down > up.1
   up > down.0, n3 > down.1, run > down.2
   up > q, down > n`,
);

/** Ready-made parts. Each one is an ordinary circuit that can be opened and changed. */
export const LIBRARY: Design = { circuits: Object.fromEntries([selector, halfAdder, fullAdder, memory, flipFlop].map((circuit) => [circuit.id, circuit])) };
