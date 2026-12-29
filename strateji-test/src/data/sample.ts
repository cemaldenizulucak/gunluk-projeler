import { fromRows } from './candles';

/** Mulberry32: small seeded random numbers, so the sample is the same for everyone. */
export function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Made-up daily prices that switch between rising, falling and sideways periods. */
export function sampleCandles(count = 1500, seed = 11) {
  const random = seeded(seed);
  const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  const regimes = [
    { drift: 0.0032, noise: 0.018 },
    { drift: -0.0028, noise: 0.024 },
    { drift: 0, noise: 0.013 },
  ];
  let regime = regimes[2]!;
  let price = 100;
  let left = 60;
  const start = Date.UTC(2022, 0, 1);
  const rows = [];
  for (let i = 0; i < count; i++) {
    if (left-- <= 0) {
      regime = regimes[Math.floor(random() * regimes.length)]!;
      left = 40 + Math.floor(random() * 110);
    }
    const open = price * (1 + normal() * 0.0015);
    const close = open * Math.exp(regime.drift + normal() * regime.noise);
    const wick = () => 1 + Math.abs(normal()) * regime.noise * 0.45;
    const high = Math.max(open, close) * wick();
    const low = Math.min(open, close) / wick();
    const volume = Math.round(8000 * (1 + (25 * Math.abs(close - open)) / open) * (0.6 + random() * 0.8));
    const round = (v: number) => Number(v.toFixed(2));
    rows.push([start + i * 86_400_000, round(open), round(high), round(low), round(close), volume]);
    price = close;
  }
  return fromRows(rows);
}
