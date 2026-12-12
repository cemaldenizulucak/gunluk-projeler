import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { formatLong, monthOf, MONTH_SHORT, type DayKey } from '../lib/dates';
import { heatmapWeeks } from '../lib/habits';

const CELL = 12;
const GAP = 3;
const LEFT = 28;
const TOP = 16;
const OPACITY = [0, 0.3, 0.55, 0.8, 1] as const;

export interface HeatmapProps {
  today: DayKey;
  color: string;
  /** 0-4 for each day. */
  levelOf: (day: DayKey) => 0 | 1 | 2 | 3 | 4;
  /** Text read for a day, e.g. "3 of 4 habits". */
  describe: (day: DayKey) => string;
  /** When set, pressing a cell (or Enter/Space) calls it, e.g. to tick a single habit. */
  onActivate?: (day: DayKey) => void;
  label: string;
  weeks?: number;
}

/**
 * Contribution-style calendar drawn in SVG. For keyboard users it acts like a grid:
 * one cell is focusable at a time (roving tabindex) and arrow keys move by day/week.
 */
export function Heatmap({ today, color, levelOf, describe, onActivate, label, weeks = 53 }: HeatmapProps) {
  const cols = useMemo(() => heatmapWeeks(today, weeks), [today, weeks]);
  const [active, setActive] = useState<DayKey>(today);
  const [hover, setHover] = useState<DayKey | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // On narrow screens start scrolled to the newest weeks.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [today]);

  // Keep the focused day valid when "today" or the range changes.
  const flat = cols.flat();
  const focusKey = flat.includes(active) ? active : today;

  const months = useMemo(() => {
    const out: { x: number; text: string }[] = [];
    let last = -1;
    cols.forEach((col, i) => {
      const first = col[0];
      if (!first) return;
      const m = monthOf(first);
      if (m !== last) {
        if (i > 0 || Number(first.slice(8)) <= 7) out.push({ x: LEFT + i * (CELL + GAP), text: MONTH_SHORT[m]! });
        last = m;
      }
    });
    // Drop a label squeezed against the next one.
    return out.filter((m, i) => i === out.length - 1 || out[i + 1]!.x - m.x >= 3 * (CELL + GAP));
  }, [cols]);

  const width = LEFT + cols.length * (CELL + GAP) + 12; // room for the last month label
  const height = TOP + 7 * (CELL + GAP);

  function move(e: KeyboardEvent<SVGSVGElement>) {
    const steps: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1, Home: -Infinity, End: Infinity };
    if (e.key === 'Enter' || e.key === ' ') {
      if (onActivate) {
        e.preventDefault();
        onActivate(focusKey);
      }
      return;
    }
    if (!(e.key in steps)) return;
    e.preventDefault();
    const days = flat.filter((d): d is DayKey => d !== null);
    const i = days.indexOf(focusKey);
    const step = steps[e.key]!;
    const j = step === -Infinity ? 0 : step === Infinity ? days.length - 1 : Math.max(0, Math.min(days.length - 1, i + step));
    const next = days[j]!;
    setActive(next);
    svgRef.current?.querySelector<SVGRectElement>(`[data-day="${next}"]`)?.focus();
  }

  const shown = hover ?? focusKey;

  return (
    <div>
      <div ref={scrollRef} className="overflow-x-auto pb-1">
        <svg
          ref={svgRef}
          role="group"
          aria-label={label}
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          onKeyDown={move}
          className="block"
        >
          {months.map((m) => (
            <text key={m.x} x={m.x} y={10} className="fill-slate-500 text-[10px] dark:fill-slate-400">
              {m.text}
            </text>
          ))}
          {['Mon', 'Wed', 'Fri'].map((d, i) => (
            <text key={d} x={0} y={TOP + (i * 2 + 1) * (CELL + GAP) - 2} className="fill-slate-500 text-[10px] dark:fill-slate-400">
              {d}
            </text>
          ))}
          {cols.map((col, w) => (
            <g key={w}>
              {col.map((day, d) =>
                day === null ? null : (
                  <rect
                    key={day}
                    role={onActivate ? 'button' : 'img'}
                    data-day={day}
                    data-level={levelOf(day)}
                    tabIndex={day === focusKey ? 0 : -1}
                    aria-label={`${formatLong(day)}: ${describe(day)}`}
                    aria-pressed={onActivate ? levelOf(day) > 0 : undefined}
                    x={LEFT + w * (CELL + GAP)}
                    y={TOP + d * (CELL + GAP)}
                    width={CELL}
                    height={CELL}
                    rx={2.5}
                    fill={levelOf(day) ? color : undefined}
                    fillOpacity={OPACITY[levelOf(day)]}
                    className={`${levelOf(day) ? '' : 'fill-slate-200 dark:fill-slate-800'} outline-none focus-visible:stroke-slate-900 focus-visible:stroke-2 dark:focus-visible:stroke-white ${
                      day === today ? 'stroke-slate-400 dark:stroke-slate-500' : ''
                    } ${onActivate ? 'cursor-pointer' : ''}`}
                    onMouseEnter={() => setHover(day)}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setActive(day)}
                    onClick={() => {
                      setActive(day);
                      onActivate?.(day);
                    }}
                  />
                ),
              )}
            </g>
          ))}
        </svg>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <p aria-live="polite" className="tabular">
          <span className="font-medium text-slate-700 dark:text-slate-200">{formatLong(shown)}</span> · {describe(shown)}
        </p>
        <div className="flex items-center gap-1" aria-hidden="true">
          Less
          {OPACITY.map((o, i) => (
            <svg key={i} width={CELL} height={CELL}>
              <rect width={CELL} height={CELL} rx={2.5} fill={i ? color : undefined} fillOpacity={o} className={i ? '' : 'fill-slate-200 dark:fill-slate-800'} />
            </svg>
          ))}
          More
        </div>
      </div>
    </div>
  );
}
