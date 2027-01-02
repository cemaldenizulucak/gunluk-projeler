import { useDeferredValue, useMemo, useState } from 'react';
import { analyse, glitchLength, MAX_TABLE_INPUTS, type Analysis, type Glitch } from '../engine/analysis';
import { labelOf, type Node } from '../engine/circuit';
import { levelWord, ON, UNKNOWN, type Level } from '../engine/levels';
import { useLatch, useLatchStore } from '../state/context';

const sign = (level: Level) => (level === UNKNOWN ? '?' : String(level));

export function TablePanel() {
  const design = useLatch((state) => state.design);
  const circuit = useLatch((state) => state.circuit());
  const simulator = useLatch((state) => state.simulator);
  // Moving and renaming leave the simulator alone. Only the order of the pins can still change the columns.
  const order = circuit.nodes
    .filter((node) => node.kind === 'input' || node.kind === 'clock' || node.kind === 'output')
    .toSorted((a, b) => a.y - b.y || a.x - b.x)
    .map((node) => `${node.id}${node.name}`)
    .join();
  const question = useMemo(() => ({ design, id: circuit.id }), [simulator, circuit.id, order]);
  const asked = useDeferredValue(question);
  const analysis = useMemo(() => analyse(asked.design, asked.id), [asked]);
  return (
    <div className="space-y-5 p-4">
      <TruthTable analysis={analysis} />
      {analysis.glitches && analysis.outputs.length > 0 && analysis.inputs.length > 0 && <Glitches key={circuit.id} analysis={analysis} />}
    </div>
  );
}

function TruthTable({ analysis }: { analysis: Analysis }) {
  const store = useLatchStore();
  const path = useLatch((state) => state.path);
  const { netlist } = useLatch((state) => state.simulator);
  useLatch((state) => state.version);
  const time = useLatch((state) => state.time());
  const { inputs, outputs, rows, loop } = analysis;
  const simulator = store.getState().simulator;
  if (inputs.length === 0 || outputs.length === 0)
    return (
      <div>
        <h2>Truth table</h2>
        <p className="mt-1 text-muted">Add at least one switch and one lamp to see every combination here.</p>
      </div>
    );
  const now = inputs.map((node) => sign(simulator.levelAt(netlist.output(path, node.id, 'out'), time))).join('');
  const settable = path.length === 0;
  const unknown = rows?.some((row) => row.outputs.includes(UNKNOWN));
  return (
    <div>
      <h2>Truth table</h2>
      {!rows ? (
        <p className="mt-1 text-muted">
          With {inputs.length} inputs there are {(2 ** inputs.length).toLocaleString('en')} combinations. The table stops at {MAX_TABLE_INPUTS} inputs.
        </p>
      ) : (
        <>
          {settable && <p className="mt-0.5 text-muted">Click a row to set the switches.</p>}
          <div className="mt-2 max-h-80 overflow-auto rounded-md border border-line">
            <table className="w-full text-center tabular-nums">
              <thead className="sticky top-0 bg-sunken">
                <tr>
                  {[...inputs, ...outputs].map((node, i) => (
                    <Heading key={node.id} node={node} first={i === inputs.length} />
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const name = row.inputs.map(sign).join('');
                  const current = name === now;
                  return (
                    <tr
                      key={name}
                      aria-current={current || undefined}
                      className={`${settable ? 'cursor-pointer hover:bg-sunken' : ''} ${current ? 'bg-cause-soft font-semibold' : ''}`}
                      onClick={settable ? () => store.getState().setInputs(row.inputs) : undefined}
                    >
                      {row.inputs.map((level, i) => (
                        <td key={inputs[i]!.id} className="px-1 py-0.5">
                          {i === 0 && settable ? (
                            <button type="button" className="w-full" aria-label={`Set ${row.inputs.map((value, at) => `${inputs[at]!.name} ${levelWord(value)}`).join(', ')}`}>
                              {level}
                            </button>
                          ) : (
                            level
                          )}
                        </td>
                      ))}
                      {row.outputs.map((level, i) => (
                        <td key={outputs[i]!.id} className={`px-1 py-0.5 ${i === 0 ? 'border-l border-edge' : ''} ${level === ON ? 'text-on' : ''}`}>
                          {row.settled ? sign(level) : '~'}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {unknown && <p className="mt-1.5 text-muted">{loop ? '? depends on what happened before. This circuit has a loop, so it can remember.' : '? means an input on the way is not connected.'}</p>}
          {rows.some((row) => !row.settled) && <p className="mt-1.5 text-muted">~ never comes to rest.</p>}
        </>
      )}
    </div>
  );
}

function Heading({ node, first }: { node: Node; first: boolean }) {
  const design = useLatch((state) => state.design);
  return (
    <th scope="col" className={`max-w-20 truncate px-1 py-1 font-semibold ${first ? 'border-l border-edge' : ''}`}>
      {labelOf(design, node)}
    </th>
  );
}

function Glitches({ analysis: { inputs, outputs, glitches, flips } }: { analysis: Analysis }) {
  const store = useLatchStore();
  const atTop = useLatch((state) => state.path.length === 0) && inputs.every((node) => node.kind === 'input');
  const [shown, setShown] = useState<{ output: string; index: number } | null>(null);
  const found = outputs.flatMap((output, i) => (glitches![i]!.length > 0 ? [{ output, list: glitches![i]!.toSorted((a, b) => glitchLength(b) - glitchLength(a)) }] : []));
  return (
    <div>
      <h2>Glitches</h2>
      {found.length === 0 ? (
        <p className="mt-1 text-muted">None. Whichever switch is flipped, every lamp changes at most once.</p>
      ) : (
        <>
          <p className="mt-0.5 text-muted">A lamp flickers before it settles, because signals arrive at different times.</p>
          <ul className="mt-2 divide-y divide-line rounded-md border border-line">
            {found.map(({ output, list }) => {
              const index = shown?.output === output.id ? Math.min(shown.index, list.length - 1) : null;
              return (
                <li key={output.id} className="p-2.5">
                  <div className="flex items-center gap-2">
                    <p className="flex-1">
                      <span className="font-semibold">{output.name}</span>{' '}
                      <span className="text-muted">
                        in {list.length} of {flips} flips
                      </span>
                    </p>
                    {atTop && (
                      <button
                        type="button"
                        className="btn h-8"
                        disabled={index !== null && list.length === 1}
                        onClick={() => {
                          const next = index === null ? 0 : (index + 1) % list.length;
                          setShown({ output: output.id, index: next });
                          store.getState().showGlitch(list[next]!, output.id);
                        }}
                      >
                        {index === null ? 'Show' : 'Next'}
                      </button>
                    )}
                  </div>
                  {index !== null && <p className="mt-1">{describe(list[index]!, inputs, output)}</p>}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

function describe(glitch: Glitch, inputs: readonly Node[], output: Node): string {
  const others = inputs.flatMap((node, i) => (i !== glitch.flipped && glitch.before[i] === ON ? [node.name] : []));
  const flip = `${inputs[glitch.flipped]!.name} turns ${glitch.before[glitch.flipped] === ON ? 'off' : 'on'}${others.length > 0 ? ` while ${others.join(', ')} ${others.length === 1 ? 'is' : 'are'} on` : ''}`;
  const length = glitchLength(glitch);
  return `${flip}: ${output.name} changes ${glitch.times.length} times and is wrong for up to ${length} ${length === 1 ? 'tick' : 'ticks'}.`;
}
