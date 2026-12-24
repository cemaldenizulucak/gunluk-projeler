const PATHS = {
  run: 'M6 4l9 6-9 6z',
  stop: 'M5 5h10v10H5z',
  table: 'M3 4h14v12H3zM3 8h14M8 8v8',
  view: 'M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5zM10 8a2 2 0 100 4 2 2 0 000-4z',
  chevron: 'M7 5l5 5-5 5',
  down: 'M5 7l5 5 5-5',
  close: 'M5 5l10 10M15 5L5 15',
  check: 'M4 10l4 4 8-9',
  menu: 'M3 5h14M3 10h14M3 15h14',
  sun: 'M10 6a4 4 0 100 8 4 4 0 000-8zM10 1v2M10 17v2M1 10h2M17 10h2M3.6 3.6l1.5 1.5M14.9 14.9l1.5 1.5M3.6 16.4l1.5-1.5M14.9 5.1l1.5-1.5',
  moon: 'M16 12A7 7 0 018 4a7 7 0 108 8z',
} as const;

export function Icon({ name, className = 'size-4' }: { name: keyof typeof PATHS; className?: string }) {
  const solid = name === 'run' || name === 'stop';
  return (
    <svg viewBox="0 0 20 20" className={`shrink-0 ${className}`} aria-hidden="true" fill={solid ? 'currentColor' : 'none'} stroke={solid ? 'none' : 'currentColor'} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}
