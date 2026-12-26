import type { PortType } from '../engine/values';
import { PortShape } from './scene/PortShape';

export function PortDot({ type }: { type: PortType }) {
  return (
    <svg width={14} height={14} viewBox="-7 -7 14 14" className="shrink-0" aria-hidden="true">
      <PortShape type={type} x={0} y={0} size={4} filled />
    </svg>
  );
}
