import { memo } from 'react';
import { nodeSize, pinLabel, pinOffset } from '../../editor/geometry';
import { delayOf, findNode, inputPorts, isGate, KIND_NAMES, labelOf, outputPorts, type Design, type Node } from '../../engine/circuit';
import { levelWord, ON, readNumber, UNKNOWN, type Level } from '../../engine/levels';
import { GateSymbol } from './GateSymbol';

interface Props {
  design: Design;
  node: Node;
  /** Levels at the inputs, then at the outputs, as one string, so that equal levels skip drawing. */
  levels: string;
  selected: boolean;
  /** Number in the chain of causes. */
  step: number | null;
  /** Inputs that have a wire, joined with a comma. */
  wired: string;
  /** False inside a part, where inputs follow what is outside. */
  live: boolean;
}

export const NodeView = memo(function NodeView({ design, node, levels, selected, step, wired, live }: Props) {
  const { width, height } = nodeSize(design, node);
  const ins = inputPorts(design, node);
  const outs = outputPorts(design, node);
  const inLevels = ins.map((_, i) => Number(levels[i]) as Level);
  const outLevels = outs.map((_, i) => Number(levels[ins.length + i]) as Level);
  const level = outLevels[0] ?? inLevels[0] ?? UNKNOWN;
  const label = labelOf(design, node);
  const role = node.kind === 'input' && live ? 'switch' : 'img';
  return (
    <g
      className="node"
      data-node={node.id}
      data-kind={node.kind}
      transform={`translate(${node.x} ${node.y})`}
      tabIndex={0}
      role={role}
      aria-checked={role === 'switch' ? level === ON : undefined}
      aria-label={role === 'switch' ? `Switch ${label}` : `${describe(node, label)}, ${node.kind === 'digit' ? (readNumber(inLevels) ?? 'unknown') : levelWord(level)}`}
    >
      <rect
        className="halo"
        x={-5}
        y={-5}
        width={width + 10}
        height={height + 10}
        rx={8}
        fill={selected ? 'var(--cause-soft)' : 'transparent'}
        stroke={selected ? 'var(--cause)' : 'none'}
        strokeWidth={1.5}
      />
      <Body design={design} node={node} width={width} height={height} level={level} inLevels={inLevels} live={live} />
      {node.name && (
        <text x={node.kind === 'digit' ? width / 2 + 5 : width / 2} y={-7} textAnchor="middle" fontSize={14} fontWeight={600} fill="var(--ink)">
          {node.name}
        </text>
      )}
      {ins.map((port, i) => (
        <PinDot key={port} node={node.id} port={port} side="in" {...pinOffset(design, node, 'in', port)} level={inLevels[i]!} open={!wired.split(',').includes(port)} />
      ))}
      {outs.map((port, i) => (
        <PinDot key={port} node={node.id} port={port} side="out" {...pinOffset(design, node, 'out', port)} level={outLevels[i]!} open={false} />
      ))}
      {step !== null && (
        <g pointerEvents="none" transform={`translate(${width - 4} -4)`}>
          <circle r={10} fill="var(--cause)" stroke="var(--bg)" strokeWidth={2} />
          <text y={4.5} textAnchor="middle" fontSize={13} fontWeight={600} fill="var(--panel)">
            {step}
          </text>
        </g>
      )}
    </g>
  );
});

const describe = (node: Node, label: string) => (node.kind === 'part' || isGate(node.kind) ? label : `${KIND_NAMES[node.kind]} ${label}`);

function Body({ design, node, width, height, level, inLevels, live }: { design: Design; node: Node; width: number; height: number; level: Level; inLevels: Level[]; live: boolean }) {
  switch (node.kind) {
    case 'input':
      return live ? <Switch on={level === ON} /> : <Source level={level} />;
    case 'clock':
      return (
        <g fill="none" stroke="var(--ink)" strokeWidth={2} strokeLinejoin="round">
          <path d="M48 20H60" />
          <rect x={4} y={4} width={44} height={32} rx={4} fill={level === ON ? 'var(--on-soft)' : 'var(--panel)'} />
          <path d="M11 27h7V13h9v14h9V13h5" stroke={level === ON ? 'var(--on)' : 'var(--ink)'} />
        </g>
      );
    case 'output':
      return (
        <g stroke="var(--ink)" strokeWidth={2}>
          <path d="M0 20H6" />
          {level === ON && <circle cx={21} cy={20} r={20} fill="var(--on)" stroke="none" opacity={0.18} />}
          <circle cx={21} cy={20} r={14} fill={level === ON ? 'var(--on)' : 'var(--panel)'} />
          {level === UNKNOWN && <Question x={21} y={25} />}
        </g>
      );
    case 'digit':
      return <Digit levels={inLevels} />;
    case 'part': {
      const inner = design.circuits[node.part!]!;
      const name = (id: string) => pinLabel(findNode(inner, id)?.name ?? '');
      const room = Math.floor((width - 14) / 7);
      return (
        <g>
          <rect x={2} y={0} width={width - 4} height={height} rx={4} fill="var(--panel)" stroke="var(--ink)" strokeWidth={2} />
          <path d={`M3 20H${width - 3}`} stroke="var(--line)" strokeWidth={1.5} />
          <text x={width / 2} y={15} textAnchor="middle" fontSize={13} fontWeight={600} fill="var(--ink)">
            {inner.name.length > room ? `${inner.name.slice(0, room - 1)}…` : inner.name}
          </text>
          {inputPorts(design, node).map((port) => (
            <text key={port} x={10} y={pinOffset(design, node, 'in', port).y + 4.5} fontSize={13} fill="var(--muted)">
              {name(port)}
            </text>
          ))}
          {outputPorts(design, node).map((port) => (
            <text key={port} x={width - 10} y={pinOffset(design, node, 'out', port).y + 4.5} textAnchor="end" fontSize={13} fill="var(--muted)">
              {name(port)}
            </text>
          ))}
        </g>
      );
    }
    default:
      return (
        <g>
          <GateSymbol gate={node.kind} height={height} pins={inputPorts(design, node).map((port) => pinOffset(design, node, 'in', port).y)} />
          {(delayOf(node) > 1 || node.kind === 'delay') && (
            <text x={node.kind === 'delay' || node.kind === 'not' ? 22 : 30} y={height / 2 + 4.5} textAnchor="middle" fontSize={13} fontWeight={600} fill="var(--ink)">
              {delayOf(node)}
            </text>
          )}
        </g>
      );
  }
}

function Switch({ on }: { on: boolean }) {
  return (
    <g>
      <path d="M50 20H60" stroke="var(--ink)" strokeWidth={2} />
      <rect x={4} y={7} width={46} height={26} rx={13} fill={on ? 'var(--on)' : 'var(--panel)'} stroke="var(--ink)" strokeWidth={2} />
      <circle cx={on ? 37 : 17} cy={20} r={8.5} fill={on ? '#fff' : 'var(--off)'} />
    </g>
  );
}

/** An input seen from inside a part. */
function Source({ level }: { level: Level }) {
  return (
    <g stroke="var(--ink)" strokeWidth={2} strokeLinejoin="round">
      <path d="M48 20H60" />
      <path d="M6 7H36L48 20L36 33H6Z" fill={level === ON ? 'var(--on)' : 'var(--panel)'} />
      {level === UNKNOWN && <Question x={24} y={25} />}
    </g>
  );
}

const Question = ({ x, y }: { x: number; y: number }) => (
  <text x={x} y={y} textAnchor="middle" fontSize={15} fontWeight={600} fill="var(--muted)" stroke="none">
    ?
  </text>
);

/** Segments a to g, clockwise from the top, then the middle one. */
const SEGMENTS = ['M33 17H53', 'M56 20V37', 'M56 43V60', 'M33 63H53', 'M30 43V60', 'M30 20V37', 'M33 40H53'];
const SHOWN: Record<string, string> = {
  0: 'abcdef',
  1: 'bc',
  2: 'abged',
  3: 'abgcd',
  4: 'fgbc',
  5: 'afgcd',
  6: 'afgedc',
  7: 'abc',
  8: 'abcdefg',
  9: 'abcdfg',
  A: 'abcefg',
  B: 'cdefg',
  C: 'adef',
  D: 'bcdeg',
  E: 'adefg',
  F: 'aefg',
};

function Digit({ levels }: { levels: readonly Level[] }) {
  const shown = SHOWN[readNumber(levels) ?? ''] ?? '';
  return (
    <g>
      <rect x={2} y={0} width={66} height={80} rx={4} fill="var(--panel)" stroke="var(--ink)" strokeWidth={2} />
      {[1, 2, 4, 8].map((weight, i) => (
        <text key={weight} x={9} y={14.5 + i * 20} fontSize={12} fill="var(--muted)">
          {weight}
        </text>
      ))}
      {SEGMENTS.map((path, i) => {
        const lit = shown.includes('abcdefg'[i]!);
        return <path key={path} d={path} stroke={lit ? 'var(--on)' : 'var(--line)'} strokeWidth={lit ? 5 : 3} strokeLinecap="round" />;
      })}
    </g>
  );
}

const PIN_COLORS = ['var(--off)', 'var(--on)', 'var(--edge)'];

function PinDot({ node, port, side, x, y, level, open }: { node: string; port: string; side: 'in' | 'out'; x: number; y: number; level: Level; open: boolean }) {
  return (
    <g className="pin" data-node={node} data-port={port} data-side={side} transform={`translate(${x} ${y})`}>
      <rect x={side === 'in' ? -14 : -6} y={-10} width={20} height={20} fill="transparent" />
      <circle r={open ? 4 : 3.5} fill={open ? 'var(--bg)' : PIN_COLORS[level]} stroke={open ? 'var(--muted)' : PIN_COLORS[level]} strokeWidth={1.5} />
    </g>
  );
}
