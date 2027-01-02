import { memo } from 'react';
import { ON, UNKNOWN, type Level } from '../../engine/levels';

const COLORS = ['var(--off)', 'var(--on)', 'var(--off)'];

/** On is thick and red, off is thin, unknown is dashed, so the levels can be told apart without colour. */
export const WireView = memo(function WireView({ id, path, level, selected }: { id: string; path: string; level: Level; selected: boolean }) {
  return (
    <g className="wire" data-wire={id} fill="none" strokeLinejoin="round">
      <path d={path} stroke={selected ? 'var(--cause)' : 'transparent'} strokeOpacity={selected ? 0.35 : 1} strokeWidth={12} />
      <path className="line" d={path} stroke={COLORS[level]} strokeWidth={level === ON ? 3.2 : 1.8} strokeDasharray={level === UNKNOWN ? '5 4' : undefined} />
    </g>
  );
});
