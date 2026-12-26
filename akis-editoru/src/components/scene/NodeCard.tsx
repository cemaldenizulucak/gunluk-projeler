import { memo } from 'react';
import { nodeTitle, type FlowNode } from '../../engine/graph';
import { defOf } from '../../engine/nodes';
import type { Result } from '../../engine/runner';
import { describeValue, formatNumber } from '../../engine/values';
import { FOOTER, HEADER, nodeSize, PORT_ROW, summaryTop, viewTop } from '../../flow/geometry';
import { fitText, textWidth, wrapText } from '../../lib/measure';
import { ChartView, MAX_BARS, MAX_POINTS } from './ChartView';
import { PortShape } from './PortShape';
import { TableView } from './TableView';

export const PAD = 12;

interface Props {
  node: FlowNode;
  result: Result | undefined;
  selected?: boolean;
  /** Ports with a wire, as `in/port` and `out/port`, joined with spaces. A string keeps `memo` effective. */
  wired: string;
  /** While a wire is dragged: the ports of this node that can take it. Undefined when nothing is dragged. */
  open?: string | undefined;
}

/** The last line of a card: the result in short, or what is wrong. */
export function resultLine(node: FlowNode, result: Result | undefined): string {
  if (!result) return '';
  if (result.status !== 'ok') return result.message;
  const { out, rest } = result.outputs;
  if (!out || node.type === 'figure' || node.type === 'sentence') return '';
  if (node.type === 'filter' && out.type === 'table' && rest?.type === 'table') {
    const total = out.table.rows.length + rest.table.rows.length;
    return `${out.table.rows.length.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} rows match`;
  }
  if (node.type === 'chart' && out.type === 'table') {
    const limit = node.params.kind === 'line' ? MAX_POINTS : MAX_BARS;
    if (out.table.rows.length > limit) return `First ${limit.toLocaleString('en-US')} of ${out.table.rows.length.toLocaleString('en-US')} rows`;
  }
  return describeValue(out);
}

/**
 * A node as plain SVG with colours from CSS variables. The canvas and the SVG export draw the same component.
 * It has no event handlers: the canvas finds nodes and ports through the data attributes.
 */
export const NodeCard = memo(function NodeCard({ node, result, selected = false, wired, open }: Props) {
  const def = defOf(node.type);
  const { width, height } = nodeSize(node);
  const title = nodeTitle(node);
  const inner = width - PAD * 2;
  const summary = def.summary(node.params);
  const line = resultLine(node, result);
  const wiredPorts = wired.split(' ');
  const openPorts = open?.split(' ');
  const accent = def.outputs[0]?.type ?? def.inputs[0]?.type ?? 'table';
  const hint = node.label && textWidth(title, 13, 650) + textWidth(def.title, 11) + 34 <= inner ? def.title : '';

  const ports = (side: 'in' | 'out') =>
    (side === 'in' ? def.inputs : def.outputs).map((port, index) => {
      const x = side === 'in' ? 0 : width;
      const y = HEADER + 6 + (index + 0.5) * PORT_ROW;
      const ready = openPorts?.includes(`${side}/${port.id}`) ?? false;
      return (
        <g key={`${side}${port.id}`} data-node={node.id} data-port={port.id} data-side={side} className="port" opacity={openPorts && !ready ? 0.35 : 1}>
          <circle cx={x} cy={y} r={13} fill={ready ? `var(--${port.type})` : 'transparent'} opacity={0.22} />
          <PortShape type={port.type} x={x} y={y} filled={wiredPorts.includes(`${side}/${port.id}`)} />
          <text x={side === 'in' ? PAD : width - PAD} y={y + 4} textAnchor={side === 'in' ? 'start' : 'end'} fontSize={12} fill="var(--muted)">
            {port.label}
          </text>
        </g>
      );
    });

  return (
    <g
      transform={`translate(${node.x} ${node.y})`}
      data-node={node.id}
      className="node"
      tabIndex={0}
      role="group"
      aria-roledescription="node"
      aria-label={[title, node.label ? def.title : '', line].filter(Boolean).join(', ')}
      opacity={open === '' ? 0.5 : 1}
    >
      <rect className="frame" width={width} height={height} rx={8} fill="var(--node)" stroke={selected ? 'var(--ink)' : 'var(--edge)'} strokeWidth={selected ? 2 : 1} />
      <PortShape type={accent} x={PAD + 4} y={HEADER / 2 + 1} size={4} filled />
      <text x={PAD + 16} y={HEADER / 2 + 5} fontSize={13} fontWeight={650} fill="var(--ink)">
        {fitText(title, inner - 16, 13, 650)}
      </text>
      {hint && (
        <text x={width - PAD} y={HEADER / 2 + 5} fontSize={11} textAnchor="end" fill="var(--muted)">
          {hint}
        </text>
      )}
      <line x1={0} x2={width} y1={HEADER} y2={HEADER} stroke="var(--line)" />
      {summary && (
        <text x={PAD} y={summaryTop(node.type) + 15} fontSize={12} fill="var(--ink)">
          {fitText(summary, inner, 12)}
        </text>
      )}
      {def.view && (
        <g transform={`translate(${PAD} ${viewTop(node.type)})`}>
          <NodeView node={node} result={result} width={inner} height={def.view.height} />
        </g>
      )}
      {result?.status === 'error' && <rect x={PAD} y={height - FOOTER + 9} width={3} height={11} rx={1.5} fill="var(--bad)" />}
      <text
        x={result?.status === 'error' ? PAD + 8 : PAD}
        y={height - FOOTER + 18}
        fontSize={12}
        fontWeight={node.type === 'number' ? 650 : 400}
        fill={result?.status === 'error' ? 'var(--bad)' : node.type === 'number' ? 'var(--ink)' : 'var(--muted)'}
      >
        {fitText(line, inner - 8, 12, node.type === 'number' ? 650 : 400)}
      </text>
      {ports('in')}
      {ports('out')}
    </g>
  );
});

function NodeView({ node, result, width, height }: { node: FlowNode; result: Result | undefined; width: number; height: number }) {
  if (node.type === 'number') return <SliderView node={node} width={width} height={height} />;
  const out = result?.status === 'ok' ? result.outputs.out : undefined;
  if (!out) return <rect y={4} width={width} height={height - 8} rx={4} fill="var(--sunken)" />;
  if (out.type === 'table') return node.type === 'chart' ? <ChartView table={out.table} kind={String(node.params.kind)} width={width} height={height} /> : <TableView table={out.table} width={width} height={height} />;
  if (out.type === 'number') {
    const text = `${node.params.prefix ?? ''}${formatNumber(out.number)}${node.params.suffix ?? ''}`;
    const size = Math.min(38, (38 * width) / Math.max(1, textWidth(text, 38, 700)));
    return (
      <text y={height / 2 + size * 0.36} fontSize={size} fontWeight={700} fill="var(--ink)">
        {text}
      </text>
    );
  }
  return (
    <text fontSize={15} fontWeight={550} fill="var(--ink)">
      {wrapText(out.text, width, 15, 3, 550).map((part, index) => (
        <tspan key={index} x={0} y={16 + index * 19}>
          {part}
        </tspan>
      ))}
    </text>
  );
}

function SliderView({ node, width, height }: { node: FlowNode; width: number; height: number }) {
  const { value, min, max } = node.params;
  const share = Number(max) > Number(min) ? Math.min(1, Math.max(0, (Number(value) - Number(min)) / (Number(max) - Number(min)))) : 0;
  const y = height / 2;
  return (
    <g data-node={node.id} data-slider="" className="slider">
      <rect x={-6} width={width + 12} height={height} fill="transparent" />
      <line x1={0} x2={width} y1={y} y2={y} stroke="var(--edge)" strokeWidth={4} strokeLinecap="round" />
      <line x1={0} x2={share * width} y1={y} y2={y} stroke="var(--number)" strokeWidth={4} strokeLinecap="round" />
      <circle cx={share * width} cy={y} r={8} fill="var(--node)" stroke="var(--number)" strokeWidth={3} />
    </g>
  );
}
