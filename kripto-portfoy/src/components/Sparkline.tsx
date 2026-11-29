/** Tiny dependency-free SVG line for the 7-day price trend in the table. */
export function Sparkline({ data, width = 96, height = 32 }: { data: number[]; width?: number; height?: number }) {
  if (data.length < 2) return <span className="text-xs text-slate-400">–</span>;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const step = width / (data.length - 1);
  const points = data.map((v, i) => `${(i * step).toFixed(1)},${(height - 2 - ((v - min) / span) * (height - 4)).toFixed(1)}`).join(' ');
  const up = data[data.length - 1]! >= data[0]!;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`7-day trend ${up ? 'up' : 'down'}`}>
      <polyline points={points} fill="none" strokeWidth="1.5" strokeLinejoin="round" className={up ? 'stroke-emerald-500' : 'stroke-rose-500'} />
    </svg>
  );
}
