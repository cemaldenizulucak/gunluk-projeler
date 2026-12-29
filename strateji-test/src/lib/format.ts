import type { ExitReason } from '../engine/types';

const money = new Intl.NumberFormat('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const MINUS = '\u2212';
const sign = (text: string, value: number) => (value < 0 ? `${MINUS}${text}` : text);

export const fmtMoney = (v: number) => sign(money.format(Math.abs(v)), v);
export const fmtProfit = (v: number) => (v > 0 ? '+' : '') + fmtMoney(v);
/** 0.123 becomes +12.3%. */
export function fmtChange(share: number) {
  const text = `${Math.abs(share * 100).toLocaleString('en', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
  return text === '0.0%' ? text : share < 0 ? MINUS + text : `+${text}`;
}
export const fmtShare = (share: number) => `${(share * 100).toFixed(1)}%`;

export const fmtFixed = (v: number, digits: number) =>
  sign(Math.abs(v).toLocaleString('en', { minimumFractionDigits: digits, maximumFractionDigits: digits }), v);

/** Keeps about five meaningful digits, for prices from 0.00001 to 100,000. */
export function fmtPrice(v: number) {
  if (Number.isNaN(v)) return '–';
  const size = Math.abs(v);
  const digits = size >= 1000 ? 1 : size >= 1 ? 2 : size > 0 ? Math.min(8, 4 - Math.floor(Math.log10(size)) - 1) : 0;
  return fmtFixed(v, digits);
}
export function fmtBig(v: number) {
  return Number.isNaN(v) ? '–' : v.toLocaleString('en', { notation: 'compact', maximumFractionDigits: 1 });
}

export function fmtDate(time: number, withClock: boolean) {
  return new Date(time).toLocaleString('en-GB', {
    timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric', ...(withClock && { hour: '2-digit', minute: '2-digit' }),
  });
}

export const REASON: Record<ExitReason, string> = {
  rule: 'Exit rule', stop: 'Stop loss', target: 'Take profit', end: 'Test ended', broke: 'Account empty',
};
