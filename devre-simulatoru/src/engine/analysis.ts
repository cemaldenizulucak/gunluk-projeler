import { circuitOf, nodesInOrder, type Design, type Node } from './circuit';
import { OFF, ON, UNKNOWN, type Level } from './levels';
import { compile, hasLoop, type Netlist } from './netlist';
import { Simulator } from './simulator';

export const MAX_TABLE_INPUTS = 8;
const SETTLE_TICKS = 2000;

export interface Row {
  inputs: Level[];
  outputs: Level[];
  /** False when the outputs were still changing when we stopped waiting. */
  settled: boolean;
}

/** One switch flips, and an output changes more often than it has to. */
export interface Glitch {
  /** Levels of all inputs before the flip. */
  before: Level[];
  /** Position of the input that flips. */
  flipped: number;
  /** Ticks of the output's changes, counted from the flip. */
  times: number[];
  /** Level of the output before and after. */
  from: Level;
  to: Level;
}

export interface Analysis {
  inputs: Node[];
  outputs: Node[];
  loop: boolean;
  /** Null when there are too many inputs to try them all. */
  rows: Row[] | null;
  /** Per output. Null when the circuit has a loop or too many inputs. */
  glitches: Glitch[][] | null;
  /** How many single flips were tried. */
  flips: number;
}

const bits = (number: number, count: number): Level[] => Array.from({ length: count }, (_, i) => ((number >> (count - 1 - i)) & 1 ? ON : OFF));

export function analyse(design: Design, circuitId: string): Analysis {
  // The table tries every input itself, so a clock counts as one more switch.
  const circuit = circuitOf(design, circuitId);
  const still = { ...circuit, nodes: circuit.nodes.map((node) => (node.kind === 'clock' ? { ...node, kind: 'input' as const, on: false } : { ...node, on: node.kind === 'input' ? false : node.on })) };
  const netlist = compile({ circuits: { ...design.circuits, [circuitId]: still } }, circuitId);
  const inputs = nodesInOrder(circuit, 'input', 'clock');
  const outputs = nodesInOrder(circuit, 'output');
  const loop = hasLoop(netlist);
  if (inputs.length > MAX_TABLE_INPUTS) return { inputs, outputs, loop, rows: null, glitches: null, flips: 0 };

  const inputNets = inputs.map((node) => netlist.index.get(node.id)!);
  const outputNets = outputs.map((node) => netlist.input([], node.id, '0'));
  const rows = loop ? rowsFromUnknown(netlist, inputNets, outputNets) : rowsInOneGo(netlist, inputNets, outputNets);
  const glitches = loop ? null : findGlitches(netlist, inputNets, outputNets);
  return { inputs, outputs, loop, rows, glitches, flips: inputs.length * 2 ** inputs.length };
}

const read = (simulator: Simulator, nets: readonly number[]) => nets.map((net): Level => simulator.levels[net] ?? UNKNOWN);
const pairs = (nets: readonly number[], levels: readonly Level[]) => nets.map((net, i): [number, Level] => [net, levels[i]!]);

/** With a loop the past matters. Every row starts from unknown levels, so an output that stays unknown depends on the past. */
function rowsFromUnknown(netlist: Netlist, inputs: number[], outputs: number[]): Row[] {
  return Array.from({ length: 2 ** inputs.length }, (_, number) => {
    const levels = bits(number, inputs.length);
    const on = new Map(pairs(inputs, levels));
    const nets = netlist.nets.map((net, id) => (on.has(id) ? { ...net, on: on.get(id) === ON } : net));
    const simulator = new Simulator({ ...netlist, nets });
    const settled = simulator.run(SETTLE_TICKS);
    return { inputs: levels, outputs: read(simulator, outputs), settled };
  });
}

/** Without a loop the past cannot matter, so one simulator walks through all rows. */
function rowsInOneGo(netlist: Netlist, inputs: number[], outputs: number[]): Row[] {
  const simulator = new Simulator(netlist);
  return Array.from({ length: 2 ** inputs.length }, (_, number) => {
    const levels = bits(number, inputs.length);
    simulator.set(pairs(inputs, levels));
    const settled = simulator.run(Infinity);
    return { inputs: levels, outputs: read(simulator, outputs), settled };
  });
}

function findGlitches(netlist: Netlist, inputs: number[], outputs: number[]): Glitch[][] {
  const simulator = new Simulator(netlist);
  const found: Glitch[][] = outputs.map(() => []);
  const flip = (before: Level[], flipped: number) => {
    const from = read(simulator, outputs);
    const time = simulator.set([[inputs[flipped]!, before[flipped] === ON ? OFF : ON]]);
    simulator.run(Infinity);
    outputs.forEach((net, i) => {
      if (net < 0) return;
      const changes = simulator.changesBetween(net, time, simulator.now);
      const to = simulator.levels[net]!;
      if (changes.length > (from[i] === to ? 0 : 1)) found[i]!.push({ before, flipped, times: changes.map((change) => change.time - time), from: from[i]!, to });
    });
  };
  for (let number = 0; number < 2 ** inputs.length; number++) {
    const levels = bits(number, inputs.length);
    simulator.set(pairs(inputs, levels));
    simulator.run(Infinity);
    levels.forEach((level, i) => {
      if (level === ON) return;
      flip(levels, i);
      // The way back is the same flip from the other side.
      flip(levels.with(i, ON), i);
    });
  }
  return found;
}

/** Longest wrong stretch of a glitch in ticks. */
export function glitchLength({ times }: Glitch): number {
  return Math.max(...times.slice(1).map((time, i) => time - times[i]!));
}
