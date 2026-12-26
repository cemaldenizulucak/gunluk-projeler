import { memo } from 'react';
import type { PortType } from '../../engine/values';
import { wirePath } from '../../flow/geometry';

interface Props {
  id: string;
  type: PortType;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  selected?: boolean;
  /** The source has no result, so nothing flows here. */
  idle?: boolean;
}

export const Wire = memo(function Wire({ id, type, x1, y1, x2, y2, selected = false, idle = false }: Props) {
  const d = wirePath({ x: x1, y: y1 }, { x: x2, y: y2 });
  return (
    <g data-edge={id} className="wire">
      <path d={d} fill="none" stroke="transparent" strokeWidth={16} />
      <path className="line" d={d} fill="none" stroke={`var(--${type})`} strokeWidth={selected ? 4 : 2} strokeLinecap="round" strokeDasharray={idle ? '3 6' : undefined} />
    </g>
  );
});
