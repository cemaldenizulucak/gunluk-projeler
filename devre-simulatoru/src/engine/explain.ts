import { findNode, labelOf, type Circuit, type Design } from './circuit';
import type { Level } from './levels';
import type { Simulator } from './simulator';

export interface Reason {
  /** Node in the circuit on screen. Null when it happened outside this part. */
  node: string | null;
  label: string;
  level: Level;
  time: number;
  /** Changes this step stands for. More than one when a signal went through the gates of a part. */
  steps: number;
}

/** The chain of causes behind a change, told with the nodes of the circuit on screen. */
export function explain(design: Design, circuit: Circuit, path: readonly string[], simulator: Simulator, changeId: number): Reason[] {
  const prefix = path.map((id) => `${id}/`).join('');
  const reasons: Reason[] = [];
  for (const { net, level, time } of simulator.chain(changeId)) {
    const { key } = simulator.netlist.nets[net]!;
    const id = key.startsWith(prefix) ? key.slice(prefix.length).split('/')[0]! : null;
    const node = id === null ? undefined : findNode(circuit, id);
    const last = reasons.at(-1);
    // A gate can appear twice in a loop, so only steps inside one part are joined.
    if (last && last.node === (node?.id ?? null) && (!node || node.kind === 'part')) {
      Object.assign(last, { level, time, steps: last.steps + 1 });
      continue;
    }
    reasons.push({ node: node?.id ?? null, label: node ? labelOf(design, node) : 'Outside this part', level, time, steps: 1 });
  }
  return reasons;
}
