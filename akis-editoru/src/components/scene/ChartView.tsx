import { useState, type PointerEvent } from 'react';
import { formatCell, formatCompact, formatNumber, type Table } from '../../engine/values';
import { fitText } from '../../lib/measure';
import { ticks } from '../../lib/scale';

export const MAX_BARS = 100;
export const MAX_POINTS = 1000;
const MAX_ROWS = 8;

interface Props {
  table: Table;
  kind: string;
  width: number;
  height: number;
}

interface Datum {
  label: string;
  value: number | null;
}

/** Up to eight bars lie on their side, so that their names can be read. More bars stand upright. */
export function ChartView({ table, kind, width, height }: Props) {
  const line = kind === 'line';
  const data = table.rows.slice(0, line ? MAX_POINTS : MAX_BARS).map(([x = null, y = null]): Datum => ({ label: formatCell(x) || '(empty)', value: typeof y === 'number' ? y : null }));
  if (data.length === 0) {
    return (
      <text x={width / 2} y={height / 2} textAnchor="middle" fontSize={12} fill="var(--muted)">
        No rows to draw
      </text>
    );
  }
  return !line && data.length <= MAX_ROWS ? <RowBars data={data} width={width} height={height} /> : <Plot data={data} line={line} width={width} height={height} />;
}

function range(data: Datum[]): number[] {
  const values = data.map((item) => item.value ?? 0);
  return ticks(Math.min(...values), Math.max(...values));
}

/** Bar with rounded corners at the far end only; the end on the zero line stays square. */
function barPath(x0: number, y0: number, length: number, thickness: number, direction: 'right' | 'left' | 'up' | 'down'): string {
  const r = Math.min(4, length, thickness / 2);
  if (direction === 'right' || direction === 'left') {
    const s = direction === 'right' ? 1 : -1;
    return `M${x0} ${y0}h${s * (length - r)}q${s * r} 0 ${s * r} ${r}v${thickness - 2 * r}q0 ${r} ${-s * r} ${r}h${-s * (length - r)}z`;
  }
  const s = direction === 'down' ? 1 : -1;
  return `M${x0} ${y0}v${s * (length - r)}q0 ${s * r} ${r} ${s * r}h${thickness - 2 * r}q${r} 0 ${r} ${-s * r}v${-s * (length - r)}z`;
}

function RowBars({ data, width, height }: { data: Datum[]; width: number; height: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const labelWidth = 92;
  const valueWidth = 46;
  const negative = data.some((item) => (item.value ?? 0) < 0);
  const values = data.map((item) => item.value ?? 0);
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const left = labelWidth + (negative ? valueWidth : 0);
  const scale = (value: number) => left + ((value - min) / (max - min || 1)) * (width - left - valueWidth);
  const row = Math.min(30, height / data.length);
  const top = (height - row * data.length) / 2;
  const thickness = Math.min(18, row - 4);
  return (
    <g fontSize={12} onPointerLeave={() => setHover(null)}>
      {data.map((item, index) => {
        const value = item.value ?? 0;
        const y = top + index * row;
        const end = scale(value);
        const middle = y + row / 2 + 4;
        return (
          <g key={index} onPointerEnter={() => setHover(index)} opacity={hover === null || hover === index ? 1 : 0.55}>
            <title>{`${item.label}: ${item.value === null ? 'empty' : formatNumber(value)}`}</title>
            <rect x={0} y={y} width={width} height={row} fill="transparent" />
            <text x={labelWidth - 8} y={middle} textAnchor="end" fill="var(--ink)">
              {fitText(item.label, labelWidth - 8, 12)}
            </text>
            {value !== 0 && <path d={barPath(scale(0), y + (row - thickness) / 2, Math.abs(end - scale(0)), thickness, value > 0 ? 'right' : 'left')} fill="var(--table)" />}
            <text x={value < 0 ? end - 5 : end + 5} y={middle} textAnchor={value < 0 ? 'end' : 'start'} fill="var(--ink)">
              {item.value === null ? 'empty' : formatCompact(value)}
            </text>
          </g>
        );
      })}
      <line x1={scale(0)} x2={scale(0)} y1={top} y2={height - top} stroke="var(--edge)" />
    </g>
  );
}

function Plot({ data, line, width, height }: { data: Datum[]; line: boolean; width: number; height: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const marks = range(data);
  const left = 38;
  const top = 18;
  const bottom = height - 18;
  const low = marks[0]!;
  const high = marks.at(-1)!;
  const slot = (width - left) / data.length;
  const x = (index: number) => left + slot * (index + 0.5);
  const y = (value: number) => bottom - ((value - low) / (high - low)) * (bottom - top);
  const thickness = Math.max(1, Math.min(24, slot - (slot > 5 ? 2 : 0.5)));

  const onPointerMove = (event: PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width > 0) setHover(Math.min(data.length - 1, Math.max(0, Math.floor(((event.clientX - box.left) / box.width) * data.length))));
  };

  let path = '';
  let pen = 'M';
  data.forEach((item, index) => {
    if (item.value === null) pen = 'M';
    else {
      path += `${pen}${x(index).toFixed(1)} ${y(item.value).toFixed(1)}`;
      pen = 'L';
    }
  });
  const active = hover === null ? undefined : data[hover];

  return (
    <g fontSize={11} fill="var(--muted)">
      {marks.map((value) => (
        <g key={value}>
          <line x1={left} x2={width} y1={y(value)} y2={y(value)} stroke={value === 0 ? 'var(--edge)' : 'var(--line)'} />
          <text x={left - 6} y={y(value) + 4} textAnchor="end">
            {formatCompact(value)}
          </text>
        </g>
      ))}
      {line ? (
        <path d={path} fill="none" stroke="var(--table)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      ) : (
        data.map((item, index) =>
          item.value ? (
            <path
              key={index}
              d={barPath(x(index) - thickness / 2, y(0), Math.abs(y(item.value) - y(0)), thickness, item.value > 0 ? 'up' : 'down')}
              fill="var(--table)"
              opacity={hover === null || hover === index ? 1 : 0.55}
            />
          ) : null,
        )
      )}
      <text x={left} y={height - 3}>
        {fitText(data[0]!.label, (width - left) / 2 - 8, 11)}
      </text>
      {data.length > 1 && (
        <text x={width} y={height - 3} textAnchor="end">
          {fitText(data.at(-1)!.label, (width - left) / 2 - 8, 11)}
        </text>
      )}
      {active && hover !== null && (
        <>
          {line && <line x1={x(hover)} x2={x(hover)} y1={top} y2={bottom} stroke="var(--edge)" />}
          {line && active.value !== null && <circle cx={x(hover)} cy={y(active.value)} r={4} fill="var(--table)" stroke="var(--node)" strokeWidth={2} />}
          <text x={width} y={10} textAnchor="end" fontSize={12} fill="var(--ink)">
            {fitText(`${active.label}: ${active.value === null ? 'empty' : formatNumber(active.value)}`, width - left, 12)}
          </text>
        </>
      )}
      <rect x={left} y={top} width={width - left} height={bottom - top} fill="transparent" onPointerMove={onPointerMove} onPointerLeave={() => setHover(null)} />
    </g>
  );
}
