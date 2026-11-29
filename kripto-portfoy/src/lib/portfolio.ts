import { CURRENCIES, type Currency, type Holding, type HoldingRow, type MarketCoin, type Rates, type Totals } from './types';

const isFiniteNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Convert money between fiat currencies with BTC-based rates. Returns null when a rate is missing. */
export function convert(amount: number, from: Currency, to: Currency, rates: Rates | undefined): number | null {
  if (from === to) return amount;
  const a = rates?.[from];
  const b = rates?.[to];
  if (!a || !b) return null;
  return (amount / a) * b;
}

/**
 * Add a buy to the portfolio. Buying a coin you already own merges the lots and keeps
 * a weighted average cost (in the currency of the existing lot).
 */
export function addHolding(holdings: Holding[], buy: Holding, rates?: Rates): Holding[] {
  const i = holdings.findIndex((h) => h.coinId === buy.coinId);
  if (i === -1) return [...holdings, buy];
  const old = holdings[i]!;
  const buyPrice = convert(buy.buyPrice, buy.buyCurrency, old.buyCurrency, rates) ?? buy.buyPrice;
  const amount = old.amount + buy.amount;
  const avg = amount > 0 ? (old.amount * old.buyPrice + buy.amount * buyPrice) / amount : 0;
  const next = [...holdings];
  next[i] = { ...old, amount, buyPrice: avg, image: buy.image ?? old.image };
  return next;
}

export function updateHolding(holdings: Holding[], coinId: string, patch: Partial<Pick<Holding, 'amount' | 'buyPrice' | 'buyCurrency'>>): Holding[] {
  return holdings.map((h) => (h.coinId === coinId ? { ...h, ...patch } : h));
}

export function removeHolding(holdings: Holding[], coinId: string): Holding[] {
  return holdings.filter((h) => h.coinId !== coinId);
}

/** Join holdings with live market data and compute value, cost, P/L and share per coin. */
export function buildRows(holdings: Holding[], markets: MarketCoin[] | undefined, currency: Currency, rates: Rates | undefined): HoldingRow[] {
  const byId = new Map((markets ?? []).map((m) => [m.id, m]));
  const rows = holdings.map((holding): HoldingRow => {
    const m = byId.get(holding.coinId);
    const price = m && isFiniteNumber(m.current_price) ? m.current_price : null;
    const value = price === null ? null : price * holding.amount;
    const unitCost = convert(holding.buyPrice, holding.buyCurrency, currency, rates);
    const cost = unitCost === null ? null : unitCost * holding.amount;
    const pnl = value !== null && cost !== null ? value - cost : null;
    const pnlPct = pnl !== null && cost ? (pnl / cost) * 100 : null;
    return {
      holding,
      image: holding.image ?? m?.image,
      price,
      value,
      cost,
      pnl,
      pnlPct,
      change24h: m?.price_change_percentage_24h ?? null,
      share: 0,
      sparkline: m?.sparkline_in_7d?.price ?? [],
    };
  });
  const total = rows.reduce((s, r) => s + (r.value ?? 0), 0);
  return rows.map((r) => ({ ...r, share: total > 0 && r.value !== null ? r.value / total : 0 }));
}

export function totals(rows: HoldingRow[]): Totals {
  let value = 0;
  let cost = 0;
  let before = 0;
  let pricedCount = 0;
  for (const r of rows) {
    if (r.value === null) continue;
    pricedCount++;
    value += r.value;
    if (r.cost !== null) cost += r.cost;
    // value 24h ago = value / (1 + change%)
    const pct = r.change24h ?? 0;
    before += r.value / (1 + pct / 100);
  }
  const pnl = value - cost;
  return {
    value,
    cost,
    pnl,
    pnlPct: cost > 0 ? (pnl / cost) * 100 : null,
    change24h: value - before,
    change24hPct: before > 0 ? ((value - before) / before) * 100 : null,
    pricedCount,
  };
}

/**
 * Portfolio value over the last 7 days, built from each coin's hourly sparkline.
 * Series can have slightly different lengths, so they are aligned from the newest point backwards.
 */
export function portfolioHistory(rows: HoldingRow[], now = Date.now()): { t: number; value: number }[] {
  const series = rows.filter((r) => r.sparkline.length > 1);
  if (series.length === 0) return [];
  const len = Math.min(...series.map((r) => r.sparkline.length));
  const step = (7 * 24 * 3600 * 1000) / (len - 1);
  const out: { t: number; value: number }[] = [];
  for (let i = 0; i < len; i++) {
    let v = 0;
    for (const r of series) {
      const s = r.sparkline;
      v += (s[s.length - len + i] ?? 0) * r.holding.amount;
    }
    out.push({ t: now - (len - 1 - i) * step, value: v });
  }
  return out;
}

export type SortKey = 'value' | 'pnl' | 'change24h' | 'name';
export function sortRows(rows: HoldingRow[], key: SortKey, dir: 'asc' | 'desc'): HoldingRow[] {
  const sign = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (key === 'name') return sign * a.holding.name.localeCompare(b.holding.name);
    const av = a[key];
    const bv = b[key];
    if (av === null && bv === null) return 0;
    if (av === null) return 1; // unknown values always last
    if (bv === null) return -1;
    return sign * (av - bv);
  });
}

/** Validate untrusted JSON (import file or localStorage) into a clean list of holdings. */
export function parseHoldings(input: unknown): Holding[] {
  const list = Array.isArray(input) ? input : (input as { holdings?: unknown })?.holdings;
  if (!Array.isArray(list)) throw new Error('File does not contain a holdings list.');
  const seen = new Set<string>();
  const out: Holding[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const coinId = typeof r.coinId === 'string' ? r.coinId.trim().toLowerCase() : '';
    if (!/^[a-z0-9-]{1,80}$/.test(coinId) || seen.has(coinId)) continue;
    const amount = Number(r.amount);
    const buyPrice = Number(r.buyPrice);
    if (!(amount > 0) || !Number.isFinite(amount) || !(buyPrice >= 0) || !Number.isFinite(buyPrice)) continue;
    const buyCurrency = CURRENCIES.includes(r.buyCurrency as Currency) ? (r.buyCurrency as Currency) : 'usd';
    const image = typeof r.image === 'string' && /^https:\/\//.test(r.image) ? r.image : undefined;
    seen.add(coinId);
    out.push({
      coinId,
      symbol: String(r.symbol ?? coinId).slice(0, 12).toLowerCase(),
      name: String(r.name ?? coinId).slice(0, 60),
      image,
      amount,
      buyPrice,
      buyCurrency,
    });
  }
  return out;
}

/** Parse a number typed by a person: accepts "1,5", "1 234.5", "1.234,5". */
export function parseAmount(text: string): number | null {
  let s = text.trim().replace(/[\s_']/g, '');
  if (!s) return null;
  if (s.includes(',') && s.includes('.')) {
    // the last separator is the decimal one
    s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (s.includes(',')) {
    s = s.replace(',', '.');
  }
  if (!/^\d*\.?\d+$|^\d+\.$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
