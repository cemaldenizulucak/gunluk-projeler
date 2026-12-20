/** App state: defaults, validation of anything coming from storage or a URL, and share links. */
import { LoanInput, LumpSum, ExtraMode } from './loan';

export const CURRENCIES = ['USD', 'EUR', 'GBP', 'TRY'] as const;
export type Currency = (typeof CURRENCIES)[number];

export interface LoanState extends LoanInput {
  currency: Currency;
}

export const LIMITS = {
  principal: { min: 1000, max: 100_000_000 },
  annualRate: { min: 0, max: 60 },
  years: { min: 1, max: 40 },
  monthlyExtra: { min: 0, max: 10_000_000 },
  lumpAmount: { min: 1, max: 100_000_000 },
  maxLumps: 8,
} as const;

export function currentMonth(d = new Date()): string {
  const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
}

export function defaultState(): LoanState {
  return {
    principal: 300_000,
    annualRate: 6.5,
    years: 30,
    startMonth: currentMonth(),
    monthlyExtra: 0,
    extraFrom: 1,
    lumpSums: [],
    mode: 'shorten',
    currency: 'USD',
  };
}

const MONTH_RE = /^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/;

const num = (v: unknown, min: number, max: number): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max ? n : null;
};

/** Returns a valid state or null. Never trusts its input (localStorage and URLs can hold anything). */
export function parseState(raw: unknown): LoanState | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const principal = num(o['principal'], LIMITS.principal.min, LIMITS.principal.max);
  const annualRate = num(o['annualRate'], LIMITS.annualRate.min, LIMITS.annualRate.max);
  const years = num(o['years'], LIMITS.years.min, LIMITS.years.max);
  if (principal === null || annualRate === null || years === null || !Number.isInteger(years))
    return null;
  const months = years * 12;
  const startMonth =
    typeof o['startMonth'] === 'string' && MONTH_RE.test(o['startMonth']) ? o['startMonth'] : null;
  if (!startMonth) return null;
  const monthlyExtra = num(
    o['monthlyExtra'] ?? 0,
    LIMITS.monthlyExtra.min,
    LIMITS.monthlyExtra.max,
  );
  const extraFrom = num(o['extraFrom'] ?? 1, 1, months);
  if (monthlyExtra === null || extraFrom === null || !Number.isInteger(extraFrom)) return null;
  const mode: ExtraMode | null =
    o['mode'] === 'lower'
      ? 'lower'
      : o['mode'] === 'shorten' || o['mode'] === undefined
        ? 'shorten'
        : null;
  const currency = (CURRENCIES as readonly unknown[]).includes(o['currency'] ?? 'USD')
    ? ((o['currency'] ?? 'USD') as Currency)
    : null;
  if (!mode || !currency) return null;
  const lumpsRaw = o['lumpSums'] ?? [];
  if (!Array.isArray(lumpsRaw) || lumpsRaw.length > LIMITS.maxLumps) return null;
  const lumpSums: LumpSum[] = [];
  for (const l of lumpsRaw) {
    if (!l || typeof l !== 'object') return null;
    const month = num((l as Record<string, unknown>)['month'], 1, months);
    const amount = num(
      (l as Record<string, unknown>)['amount'],
      LIMITS.lumpAmount.min,
      LIMITS.lumpAmount.max,
    );
    if (month === null || amount === null || !Number.isInteger(month)) return null;
    lumpSums.push({ month, amount });
  }
  return {
    principal,
    annualRate,
    years,
    startMonth,
    monthlyExtra,
    extraFrom,
    lumpSums,
    mode,
    currency,
  };
}

/** Short, readable share link: `#p=300000&r=6.5&y=30&s=2027-01&x=200&xf=1&m=shorten&c=USD&l=12:5000,24:3000` */
export function toHash(s: LoanState): string {
  const q = new URLSearchParams({
    p: String(s.principal),
    r: String(s.annualRate),
    y: String(s.years),
    s: s.startMonth,
    x: String(s.monthlyExtra),
    xf: String(s.extraFrom),
    m: s.mode,
    c: s.currency,
  });
  if (s.lumpSums.length) q.set('l', s.lumpSums.map((l) => `${l.month}:${l.amount}`).join(','));
  return '#' + q.toString();
}

export function fromHash(hash: string): LoanState | null {
  const h = hash.replace(/^#/, '');
  if (!h) return null;
  const q = new URLSearchParams(h);
  const lumps = (q.get('l') ?? '')
    .split(',')
    .filter(Boolean)
    .map((part) => {
      const [month, amount] = part.split(':');
      return { month: Number(month), amount: Number(amount) };
    });
  return parseState({
    principal: q.get('p'),
    annualRate: q.get('r'),
    years: q.get('y'),
    startMonth: q.get('s'),
    monthlyExtra: q.get('x') ?? 0,
    extraFrom: q.get('xf') ?? 1,
    mode: q.get('m') ?? 'shorten',
    currency: q.get('c') ?? 'USD',
    lumpSums: lumps,
  });
}

export interface Scenario {
  id: string;
  name: string;
  state: LoanState;
}

export function parseScenarios(raw: unknown): Scenario[] {
  if (!Array.isArray(raw)) return [];
  const out: Scenario[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const state = parseState(o['state']);
    if (typeof o['id'] === 'string' && typeof o['name'] === 'string' && o['name'].trim() && state) {
      out.push({ id: o['id'], name: o['name'].trim().slice(0, 40), state });
    }
  }
  return out.slice(0, 6);
}
