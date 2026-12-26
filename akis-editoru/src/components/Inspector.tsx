import { checkConnection, findNode, nodeTitle, type FlowNode } from '../engine/graph';
import { defOf, type Port } from '../engine/nodes';
import type { Results } from '../engine/runner';
import { describeValue, formatCell, isNumericColumn, type Table, type Value } from '../engine/values';
import { useFlow, useFlowStore } from '../state/context';
import { FieldEditor } from './fields';
import { Icon } from './Icon';
import { PortDot } from './PortDot';

const PREVIEW_ROWS = 50;

/** Settings of the selection. On phones it is a sheet at the bottom that only shows with a selection. */
export function Inspector() {
  const selection = useFlow((state) => state.selection);
  const node = useFlow((state) => (state.selection.nodes.size === 1 ? findNode(state.flow, [...state.selection.nodes][0]!) : undefined));
  const edge = useFlow((state) => (state.selection.nodes.size === 0 ? state.flow.edges.find((candidate) => state.selection.edges.has(candidate.id)) : undefined));
  if (!node && !edge && selection.nodes.size === 0) return null;
  return (
    <aside
      aria-label="Settings"
      className="max-md:absolute max-md:inset-x-0 max-md:bottom-0 max-md:z-20 max-md:max-h-[48%] max-md:rounded-t-xl max-md:border-t max-md:shadow-2xl w-full shrink-0 overflow-y-auto border-line bg-panel p-4 md:w-76 md:border-l"
    >
      {node ? <NodeSettings key={node.id} node={node} /> : edge ? <EdgeSettings edgeId={edge.id} /> : <GroupSettings count={selection.nodes.size} />}
    </aside>
  );
}

function CloseButton() {
  const store = useFlowStore();
  return (
    <button type="button" className="btn btn-quiet px-1.5 md:hidden" aria-label="Close settings" onClick={() => store.getState().select({})}>
      <Icon name="close" />
    </button>
  );
}

function NodeSettings({ node }: { node: FlowNode }) {
  const store = useFlowStore();
  const flow = useFlow((state) => state.flow);
  const results = useFlow((state) => state.results);
  const def = defOf(node.type);
  const { setLabel, setParam, duplicate, removeSelection } = store.getState();
  const result = results.get(node.id);
  const tableOn = (port: string): Table | undefined => {
    const edge = flow.edges.find((candidate) => candidate.target === node.id && candidate.targetPort === port);
    const value = edge && valueOf(results, edge.source, edge.sourcePort);
    return value?.type === 'table' ? value.table : undefined;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{def.title}</h2>
          <p className="text-sm text-muted">{def.about}</p>
        </div>
        <CloseButton />
      </div>

      {result && result.status !== 'ok' && (
        <p role="status" className={`rounded-md px-3 py-2 text-sm ${result.status === 'error' ? 'bg-bad-soft text-bad' : 'bg-sunken text-muted'}`}>
          {result.message}
        </p>
      )}

      <div>
        <label htmlFor="node-name" className="mb-1 block text-sm font-medium">
          Name
        </label>
        <input id="node-name" className="field" value={node.label} placeholder={def.title} maxLength={60} onChange={(event) => setLabel(node.id, event.target.value)} />
      </div>

      {def.fields.map(
        (field) =>
          (field.kind !== 'column' || !field.when || field.when(node.params)) && (
            <FieldEditor key={field.id} field={field} value={node.params[field.id] ?? ''} table={field.kind === 'column' ? tableOn(field.of) : field.kind === 'formula' ? tableOn('in') : undefined} onChange={(value) => setParam(node.id, field.id, value)} />
          ),
      )}

      {def.inputs.length > 0 && (
        <section className="space-y-2 border-t border-line pt-3">
          <h3 className="text-sm font-semibold">Inputs</h3>
          {def.inputs.map((port) => (
            <InputSource key={port.id} node={node} port={port} />
          ))}
        </section>
      )}

      {result?.status === 'ok' && def.outputs.map((port) => result.outputs[port.id] && <Output key={port.id} port={port} value={result.outputs[port.id]!} />)}
      {result?.status === 'ok' && def.outputs.length === 0 && result.outputs.out?.type === 'table' && <Output port={{ id: 'out', label: 'Rows', type: 'table' }} value={result.outputs.out} />}

      <div className="flex gap-2 border-t border-line pt-3">
        <button type="button" className="btn" onClick={duplicate}>
          Duplicate
        </button>
        <button type="button" className="btn" onClick={removeSelection}>
          Delete
        </button>
      </div>
    </div>
  );
}

const valueOf = (results: Results, node: string, port: string): Value | undefined => {
  const result = results.get(node);
  return result?.status === 'ok' ? result.outputs[port] : undefined;
};

/** Connects an input without dragging: a list of every output that is allowed here. */
function InputSource({ node, port }: { node: FlowNode; port: Port }) {
  const store = useFlowStore();
  const flow = useFlow((state) => state.flow);
  const current = flow.edges.find((edge) => edge.target === node.id && edge.targetPort === port.id);
  const options = flow.nodes.flatMap((source) =>
    defOf(source.type).outputs.flatMap((output) => {
      const connection = { source: source.id, sourcePort: output.id, target: node.id, targetPort: port.id };
      if (!checkConnection(flow, connection).ok) return [];
      return [{ key: JSON.stringify([source.id, output.id]), label: defOf(source.type).outputs.length > 1 ? `${nodeTitle(source)}: ${output.label}` : nodeTitle(source), connection }];
    }),
  );
  const id = `input-${port.id}`;
  return (
    <div className="flex items-center gap-2">
      <PortDot type={port.type} />
      <label htmlFor={id} className="w-20 shrink-0 text-sm">
        {port.label}
      </label>
      <select
        id={id}
        className="field min-w-0 flex-1"
        value={current ? JSON.stringify([current.source, current.sourcePort]) : ''}
        onChange={(event) => {
          const option = options.find((candidate) => candidate.key === event.target.value);
          if (option) store.getState().connect(option.connection);
          else if (current) store.getState().disconnect(current.id);
        }}
      >
        <option value="">{port.optional ? 'Not used' : 'Not connected'}</option>
        {options.map((option) => (
          <option key={option.key} value={option.key}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function Output({ port, value }: { port: Port; value: Value }) {
  return (
    <section className="border-t border-line pt-3">
      <h3 className="flex items-baseline justify-between gap-2 text-sm font-semibold">
        {port.label}
        <span className="truncate font-normal text-muted">{describeValue(value)}</span>
      </h3>
      {value.type === 'table' && <DataTable table={value.table} label={port.label} />}
    </section>
  );
}

function DataTable({ table, label }: { table: Table; label: string }) {
  const numeric = table.columns.map((_, index) => isNumericColumn(table, index));
  return (
    <div className="mt-2 max-h-64 overflow-auto rounded-md border border-line" tabIndex={0} role="region" aria-label={`${label}, first rows`}>
      <table className="w-full text-sm tabular-nums">
        <thead className="sticky top-0 bg-sunken">
          <tr>
            {table.columns.map((column, index) => (
              <th key={column} scope="col" className={`px-2 py-1 font-semibold whitespace-nowrap ${numeric[index] ? 'text-right' : 'text-left'}`}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.slice(0, PREVIEW_ROWS).map((row, rowIndex) => (
            <tr key={rowIndex} className="border-t border-line">
              {row.map((cell, index) => (
                <td key={index} className={`max-w-48 truncate px-2 py-1 whitespace-nowrap ${numeric[index] ? 'text-right' : ''}`}>
                  {formatCell(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {table.rows.length > PREVIEW_ROWS && <p className="border-t border-line px-2 py-1 text-sm text-muted">First {PREVIEW_ROWS} rows</p>}
      {table.rows.length === 0 && <p className="px-2 py-1 text-sm text-muted">No rows</p>}
    </div>
  );
}

function EdgeSettings({ edgeId }: { edgeId: string }) {
  const store = useFlowStore();
  const flow = useFlow((state) => state.flow);
  const results = useFlow((state) => state.results);
  const edge = flow.edges.find((candidate) => candidate.id === edgeId);
  const source = edge && findNode(flow, edge.source);
  const target = edge && findNode(flow, edge.target);
  if (!edge || !source || !target) return null;
  const value = valueOf(results, edge.source, edge.sourcePort);
  const port = defOf(source.type).outputs.find((output) => output.id === edge.sourcePort)!;
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">Wire</h2>
          <p className="text-sm text-muted">
            From “{nodeTitle(source)}” to “{nodeTitle(target)}”
          </p>
        </div>
        <CloseButton />
      </div>
      {value ? <Output port={port} value={value} /> : <p className="text-sm text-muted">Nothing flows here yet.</p>}
      <button type="button" className="btn" onClick={() => store.getState().disconnect(edge.id)}>
        Delete wire
      </button>
    </div>
  );
}

function GroupSettings({ count }: { count: number }) {
  const store = useFlowStore();
  const { duplicate, removeSelection } = store.getState();
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between">
        <h2 className="font-semibold">{count} nodes selected</h2>
        <CloseButton />
      </div>
      <div className="flex gap-2">
        <button type="button" className="btn" onClick={duplicate}>
          Duplicate
        </button>
        <button type="button" className="btn" onClick={removeSelection}>
          Delete
        </button>
      </div>
    </div>
  );
}
