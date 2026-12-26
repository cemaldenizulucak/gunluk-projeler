import type { PortType } from '../../engine/values';

/** Each data type has its own colour and its own shape, so colour is never the only sign. */
export function PortShape({ type, x, y, size = 5, filled }: { type: PortType; x: number; y: number; size?: number; filled: boolean }) {
  const style = { fill: filled ? `var(--${type})` : 'var(--node)', stroke: `var(--${type})`, strokeWidth: 2 };
  if (type === 'number') return <circle cx={x} cy={y} r={size} {...style} />;
  if (type === 'table') return <rect x={x - size} y={y - size} width={size * 2} height={size * 2} rx={1.5} {...style} />;
  const d = size * 1.3;
  return <path d={`M${x} ${y - d}L${x + d} ${y}L${x} ${y + d}L${x - d} ${y}Z`} strokeLinejoin="round" {...style} />;
}
