const COLORS = ['#f59e0b', '#6366f1', '#10b981', '#ef4444', '#0ea5e9', '#a855f7', '#14b8a6', '#f97316'];

/** Coin logo with a lettered fallback when the image is missing or fails to load. */
export function CoinIcon({ src, symbol, size = 32 }: { src?: string; symbol: string; size?: number }) {
  const color = COLORS[[...symbol].reduce((s, c) => s + c.charCodeAt(0), 0) % COLORS.length];
  if (src) {
    return (
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        className="shrink-0 rounded-full bg-white"
        onError={(e) => (e.currentTarget.style.visibility = 'hidden')}
      />
    );
  }
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full text-xs font-bold text-white"
      style={{ width: size, height: size, background: color }}
    >
      {symbol.slice(0, 3).toUpperCase()}
    </span>
  );
}
