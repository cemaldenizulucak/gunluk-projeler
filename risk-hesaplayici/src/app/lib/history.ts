import { Direction, TradeInput, TradeResult } from './risk';

/** One saved calculation ("trade plan"). */
export interface SavedPlan {
  id: string;
  savedAt: string;
  symbol: string;
  currency: string;
  input: TradeInput;
  summary: {
    direction: Direction;
    qty: number;
    riskAmount: number;
    rewardRisk: number | null;
  };
}

export const MAX_PLANS = 50;

export function newId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

export function toPlan(
  symbol: string,
  currency: string,
  input: TradeInput,
  result: TradeResult,
): SavedPlan {
  return {
    id: newId(),
    savedAt: new Date().toISOString(),
    symbol: symbol.trim().toUpperCase() || 'Untitled',
    currency,
    input: structuredClone(input),
    summary: {
      direction: result.direction,
      qty: result.qty,
      riskAmount: result.riskAmount,
      rewardRisk: result.rewardRisk,
    },
  };
}

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

export function isInput(v: unknown): v is TradeInput {
  if (!v || typeof v !== 'object') return false;
  const i = v as Record<string, unknown>;
  return (
    isNum(i['balance']) &&
    (i['riskMode'] === 'percent' || i['riskMode'] === 'amount') &&
    isNum(i['riskValue']) &&
    isNum(i['entry']) &&
    isNum(i['stop']) &&
    isNum(i['leverage']) &&
    isNum(i['feePct']) &&
    isNum(i['qtyStep']) &&
    Array.isArray(i['targets']) &&
    (i['targets'] as unknown[]).every(
      (t) =>
        !!t &&
        typeof t === 'object' &&
        isNum((t as Record<string, unknown>)['price']) &&
        isNum((t as Record<string, unknown>)['closePct']),
    )
  );
}

/** Reads saved plans from untrusted JSON (old versions, hand edits). Bad rows are dropped. */
export function parsePlans(raw: string | null): SavedPlan[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.filter(
      (p): p is SavedPlan =>
        !!p &&
        typeof p === 'object' &&
        typeof p.id === 'string' &&
        typeof p.savedAt === 'string' &&
        typeof p.symbol === 'string' &&
        typeof p.currency === 'string' &&
        isInput(p.input) &&
        !!p.summary &&
        isNum(p.summary.qty),
    );
  } catch {
    return [];
  }
}

function csvCell(value: string | number): string {
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Spreadsheet-friendly export of the saved plans. */
export function plansToCsv(plans: SavedPlan[]): string {
  const header = [
    'saved_at',
    'symbol',
    'direction',
    'entry',
    'stop',
    'targets',
    'quantity',
    'risk',
    'currency',
    'reward_risk',
    'leverage',
  ];
  const rows = plans.map((p) => [
    p.savedAt,
    p.symbol,
    p.summary.direction,
    p.input.entry,
    p.input.stop,
    p.input.targets.map((t) => `${t.price}@${t.closePct}%`).join(' '),
    p.summary.qty,
    Math.round(p.summary.riskAmount * 100) / 100,
    p.currency,
    p.summary.rewardRisk === null ? '' : Math.round(p.summary.rewardRisk * 100) / 100,
    p.input.leverage,
  ]);
  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
}
