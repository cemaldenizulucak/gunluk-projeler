import { useMemo } from 'react';
import { explain, type Reason } from '../engine/explain';
import { useLatch } from '../state/context';

const SHOWN = 12;

/** The steps behind the signal that was asked about, with the numbers that the circuit and the list share. */
export function useReasons(): (Reason & { number: number })[] {
  const question = useLatch((state) => state.question);
  const simulator = useLatch((state) => state.simulator);
  const design = useLatch((state) => state.design);
  const path = useLatch((state) => state.path);
  const circuit = useLatch((state) => state.circuit());
  return useMemo(() => {
    const change = question && simulator.lastChange(question.net, question.time);
    if (!change) return [];
    // In a loop the chain can go back forever. Only the latest steps are of interest.
    return explain(design, circuit, path, simulator, change.id)
      .slice(-SHOWN)
      .map((reason, i) => ({ ...reason, number: i + 1 }));
  }, [question, simulator, design, circuit, path]);
}
