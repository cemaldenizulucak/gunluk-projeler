import { CURRENCIES, Invoice, LineItem, Party, STATUSES } from './invoice';

/**
 * localStorage is user-controlled input: it can be missing, full, corrupted or from an
 * older version. Everything read back goes through these guards instead of a blind cast.
 */

const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function toParty(v: unknown): Party {
  const o = isObj(v) ? v : {};
  return { name: str(o['name']), email: str(o['email']), address: str(o['address']) };
}

function toItem(v: unknown): LineItem {
  const o = isObj(v) ? v : {};
  return {
    description: str(o['description']),
    quantity: num(o['quantity']),
    unitPrice: num(o['unitPrice']),
    taxRate: num(o['taxRate']),
  };
}

export function toInvoice(v: unknown): Invoice | null {
  if (!isObj(v) || typeof v['id'] !== 'string' || typeof v['number'] !== 'string') return null;
  const currency = CURRENCIES.find((c) => c === v['currency']) ?? 'USD';
  const status = STATUSES.find((s) => s === v['status']) ?? 'draft';
  const logo = typeof v['logo'] === 'string' && v['logo'].startsWith('data:image/') ? v['logo'] : null;
  return {
    id: v['id'],
    number: v['number'],
    status,
    issueDate: str(v['issueDate']),
    dueDate: str(v['dueDate']),
    currency,
    from: toParty(v['from']),
    to: toParty(v['to']),
    items: Array.isArray(v['items']) ? v['items'].map(toItem) : [],
    discountType: v['discountType'] === 'amount' ? 'amount' : 'percent',
    discountValue: num(v['discountValue']),
    shipping: num(v['shipping']),
    notes: str(v['notes']),
    logo,
    updatedAt: str(v['updatedAt'], new Date(0).toISOString()),
  };
}

export function parseInvoices(raw: string | null): Invoice[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.map(toInvoice).filter((i): i is Invoice => i !== null);
  } catch {
    return [];
  }
}

export function readKey(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** Returns false when the browser refuses the write (private mode, quota full). */
export function writeKey(key: string, value: string): boolean {
  try {
    globalThis.localStorage?.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
