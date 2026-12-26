import { findNode, outputPort, type Flow, type FlowEdge } from '../../engine/graph';
import type { Results } from '../../engine/runner';
import { portPoint } from '../../flow/geometry';
import type { Selection } from '../../state/store';
import { NodeCard } from './NodeCard';
import { Wire } from './Wire';

interface Props {
  flow: Flow;
  results: Results;
  selection?: Selection;
  /** Wire that is being moved and is drawn by the canvas instead. */
  hiddenEdge?: string | null;
  openPorts?: ReadonlySet<string> | undefined;
  openSide?: 'in' | 'out';
}

export function FlowScene({ flow, results, selection, hiddenEdge, openPorts, openSide = 'in' }: Props) {
  const wired = new Map<string, string[]>();
  const mark = (node: string, port: string) => wired.set(node, [...(wired.get(node) ?? []), port]);
  for (const edge of flow.edges) {
    if (edge.id === hiddenEdge) continue;
    mark(edge.source, `out/${edge.sourcePort}`);
    mark(edge.target, `in/${edge.targetPort}`);
  }
  return (
    <>
      {flow.edges.map((edge) => edge.id !== hiddenEdge && <FlowWire key={edge.id} edge={edge} flow={flow} results={results} selected={selection?.edges.has(edge.id) ?? false} />)}
      {flow.nodes.map((node) => (
        <NodeCard
          key={node.id}
          node={node}
          result={results.get(node.id)}
          selected={selection?.nodes.has(node.id) ?? false}
          wired={(wired.get(node.id) ?? []).join(' ')}
          open={
            openPorts &&
            [...openPorts]
              .filter((key) => key.startsWith(`${node.id}/`))
              .map((key) => `${openSide}/${key.slice(node.id.length + 1)}`)
              .join(' ')
          }
        />
      ))}
    </>
  );
}

function FlowWire({ edge, flow, results, selected }: { edge: FlowEdge; flow: Flow; results: Results; selected: boolean }) {
  const source = findNode(flow, edge.source);
  const target = findNode(flow, edge.target);
  if (!source || !target) return null;
  const from = portPoint(source, 'out', edge.sourcePort);
  const to = portPoint(target, 'in', edge.targetPort);
  return (
    <Wire
      id={edge.id}
      type={outputPort(source, edge.sourcePort)?.type ?? 'table'}
      x1={from.x}
      y1={from.y}
      x2={to.x}
      y2={to.y}
      selected={selected}
      idle={results.get(source.id)?.status !== 'ok'}
    />
  );
}
