import { build } from '../data/build';
import { EXAMPLES } from '../data/examples';
import { LIBRARY } from '../data/library';
import { analyse, glitchLength } from './analysis';
import { MAIN, type Design } from './circuit';
import { explain } from './explain';
import { evaluate, OFF, ON, UNKNOWN, type Level } from './levels';
import { compile, hasLoop } from './netlist';
import { Simulator } from './simulator';

const example = (id: string) => EXAMPLES.find((entry) => entry.id === id)!.design;
const start = (design: Design, known?: Map<string, Level>) => {
  const simulator = new Simulator(compile(design, MAIN), known);
  const net = (key: string) => simulator.netlist.index.get(key)!;
  const number = (digit: string) => [0, 1, 2, 3].reduce((sum, bit) => sum + (simulator.levels[simulator.netlist.input([], digit, String(bit))] === ON ? 2 ** bit : 0), 0);
  return { simulator, net, number, flip: (key: string) => simulator.set([[net(key), simulator.plannedLevel(net(key)) === ON ? OFF : ON]]) };
};

describe('gates', () => {
  it('answer early when one input decides, and stay unknown otherwise', () => {
    expect(evaluate('and', [OFF, UNKNOWN])).toBe(OFF);
    expect(evaluate('and', [ON, UNKNOWN])).toBe(UNKNOWN);
    expect(evaluate('nor', [ON, UNKNOWN])).toBe(OFF);
    expect(evaluate('xor', [ON, UNKNOWN])).toBe(UNKNOWN);
    expect(evaluate('xor', [ON, ON, ON])).toBe(ON);
    expect(evaluate('nand', [ON, ON, ON])).toBe(OFF);
  });
});

describe('simulator', () => {
  it('shows the dropout of the selector and where it comes from', () => {
    const { simulator, net, flip } = start(example('glitch'));
    const time = flip('s');
    expect(simulator.run(100)).toBe(true);
    const changes = simulator.changesBetween(net('or'), 0, simulator.now);
    expect(changes.map(({ time: at, level }) => [at - time, level])).toEqual([
      [2, OFF],
      [3, ON],
    ]);
    const why = explain(example('glitch'), example('glitch').circuits.main!, [], simulator, changes[1]!.id);
    expect(why.map(({ node, level, time: at }) => [node, level, at - time])).toEqual([
      ['s', OFF, 0],
      ['not', ON, 1],
      ['low', ON, 2],
      ['or', ON, 3],
    ]);
  });

  it('applies all changes of one tick together, whatever the order of the gates', () => {
    const wires = `s > x.0, s > d, d > x.1, x > z`;
    for (const swapped of [false, true]) {
      const rows: Parameters<typeof build>[2] = [
        ['x', 'xor', 0, 0],
        ['d', 'delay', 0, 0, { delay: 3 }],
        ['s', 'input', 0, 0, { name: 'S' }],
        ['z', 'output', 0, 0],
      ];
      const { simulator, net, flip } = start({ circuits: { main: build(MAIN, '', swapped ? rows.reverse() : rows, wires) } });
      const time = flip('s');
      simulator.run(50);
      expect(simulator.changesBetween(net('x'), 0, 99).map((change) => change.time - time)).toEqual([1, 4]);
    }
  });

  it('adds every pair of numbers', () => {
    const { simulator, net, number } = start(example('adder'));
    for (let a = 0; a < 16; a++)
      for (let b = 0; b < 16; b++) {
        simulator.set(
          [0, 1, 2, 3].flatMap((bit): [number, Level][] => [
            [net(`a${bit}`), a & (1 << bit) ? ON : OFF],
            [net(`b${bit}`), b & (1 << bit) ? ON : OFF],
          ]),
        );
        expect(simulator.run(200)).toBe(true);
        const carry = simulator.levels[simulator.netlist.input([], 'carry', '0')] === ON ? 16 : 0;
        expect(number('sum') + carry).toBe(a + b);
      }
  });

  it('counts with flip-flops made of NAND gates and starts again after 15', () => {
    const { simulator, number, flip } = start(example('counter'));
    flip('run');
    const seen: number[] = [];
    // Look just before the clock turns on again, when everything has come to rest.
    for (let i = 0; i < 18; i++) {
      simulator.advance(19 + i * 40);
      seen.push(number('count'));
    }
    expect(seen).toEqual([...Array(16).keys(), 0, 1]);
  });

  it('remembers, and does not know what it holds before the first set', () => {
    const { simulator, net, flip } = start(example('memory'));
    expect(simulator.levels[net('top')]).toBe(UNKNOWN);
    for (const step of ['s', 's']) {
      flip(step);
      simulator.run(50);
    }
    expect(simulator.levels[net('top')]).toBe(ON);
    // Memory survives an edit of the circuit.
    const again = start(example('memory'), simulator.snapshot());
    expect(again.simulator.levels[again.net('top')]).toBe(ON);
    flip('r');
    simulator.run(50);
    expect(simulator.levels[net('top')]).toBe(OFF);
  });

  it('keeps a ring going forever with a bounded history', () => {
    const { simulator, net, flip } = start(example('ring'));
    flip('go');
    simulator.advance(30_000);
    expect(simulator.idle).toBe(false);
    expect(simulator.start).toBeGreaterThan(0);
    const last = simulator.lastChange(net('two'), simulator.now)!;
    expect(simulator.levelAt(net('two'), last.time)).toBe(last.level);
    expect(simulator.levelAt(net('two'), last.time - 1)).not.toBe(last.level);
    expect(simulator.chain(last.id).length).toBeGreaterThan(100);
  });
});

describe('netlist', () => {
  it('gives a wire inside a part the net of the copy it belongs to', () => {
    const netlist = compile(example('adder'), MAIN);
    expect(netlist.output(['f2'], 'a', 'out')).toBe(netlist.index.get('a2'));
    expect(netlist.output(['f2', 'one'], 'a', 'out')).toBe(netlist.index.get('a2'));
    expect(netlist.output([], 'f0', 'carry')).toBe(netlist.index.get('f0/and'));
    expect(netlist.output([], 'f1', 'out')).toBe(netlist.index.get('f1/or'));
    expect(netlist.input(['f2'], 'two', 'b')).toBe(netlist.index.get('f1/or'));
  });

  it('survives a part that only passes a signal through and feeds itself', () => {
    const pass = build(
      'pass',
      'Pass',
      [
        ['i', 'input', 0, 0],
        ['o', 'output', 0, 0],
      ],
      'i > o',
    );
    const main = build(
      MAIN,
      '',
      [
        ['p', 'part:pass', 0, 0],
        ['z', 'output', 0, 0],
      ],
      'p.o > p.i, p.o > z',
    );
    const netlist = compile({ circuits: { main, pass } }, MAIN);
    expect(netlist.input([], 'z', '0')).toBe(-1);
  });

  it('finds loops', () => {
    expect(hasLoop(compile(example('memory'), MAIN))).toBe(true);
    expect(hasLoop(compile(example('adder'), MAIN))).toBe(false);
  });
});

describe('analysis', () => {
  it('fills in the truth table', () => {
    const { rows, loop } = analyse(LIBRARY, 'full-adder');
    expect(loop).toBe(false);
    expect(rows!.map(({ inputs, outputs }) => [...inputs, ...outputs].join(''))).toEqual(['00000', '00110', '01010', '01101', '10010', '10101', '11001', '11111']);
  });

  it('marks outputs that depend on the past', () => {
    const { rows, loop, glitches } = analyse(example('memory'), MAIN);
    expect(loop).toBe(true);
    expect(glitches).toBeNull();
    // Reset, set: nothing on means "as before".
    expect(rows!.map(({ outputs }) => outputs)).toEqual([
      [UNKNOWN, UNKNOWN],
      [ON, OFF],
      [OFF, ON],
      [OFF, OFF],
    ]);
  });

  it('finds the one flip that disturbs the selector, and none once it is repaired', () => {
    const { glitches, flips } = analyse(example('glitch'), MAIN);
    expect(flips).toBe(24);
    expect(glitches![0]).toEqual([{ before: [ON, ON, ON], flipped: 1, times: [2, 3], from: ON, to: ON }]);
    expect(glitchLength(glitches![0]![0]!)).toBe(1);
    expect(analyse(example('fixed'), MAIN).glitches![0]).toEqual([]);
  });

  it('notices a circuit that never comes to rest', () => {
    expect(analyse(example('ring'), MAIN).rows!.map((row) => row.settled)).toEqual([true, true]);
    const { simulator, flip } = start(example('ring'));
    flip('go');
    expect(simulator.run(1000)).toBe(false);
  });
});
