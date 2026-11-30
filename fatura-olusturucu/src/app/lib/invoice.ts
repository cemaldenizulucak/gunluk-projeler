/**
 * Invoice domain model and calculations.
 * Pure TypeScript, no Angular imports, so everything here is unit-tested directly.
 */

export const CURRENCIES = ['USD', 'EUR', 'GBP', 'TRY'] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];

export const STATUSES = ['draft', 'sent', 'paid'] as const;
export type InvoiceStatus = (typeof STATUSES)[number];

export type DiscountType = 'percent' | 'amount';

export interface LineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  /** Tax rate in percent, e.g. 20 for 20 % VAT. */
  taxRate: number;
}

export interface Party {
  name: string;
  email: string;
  address: string;
}

export interface Invoice {
  id: string;
  number: string;
  status: InvoiceStatus;
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  currency: CurrencyCode;
  from: Party;
  to: Party;
  items: LineItem[];
  discountType: DiscountType;
  discountValue: number;
  shipping: number;
  notes: string;
  /** Logo as a data URL, kept small so it fits in localStorage. */
  logo: string | null;
  updatedAt: string;
}

export interface TaxLine {
  rate: number;
  base: number;
  amount: number;
}

export interface Totals {
  subtotal: number;
  discount: number;
  taxableBase: number;
  taxes: TaxLine[];
  taxTotal: number;
  shipping: number;
  total: number;
}

/** Round to cents without the classic 1.005 → 1.00 float error. */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function safe(n: number): number {
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function lineAmount(item: LineItem): number {
  return round2(safe(item.quantity) * safe(item.unitPrice));
}

/**
 * Discount is applied to the subtotal before tax and spread over the lines
 * proportionally, so every tax rate is charged on the discounted amount.
 * Shipping is added after tax and is not taxed.
 */
export function calculateTotals(
  invoice: Pick<Invoice, 'items' | 'discountType' | 'discountValue' | 'shipping'>,
): Totals {
  const subtotal = round2(invoice.items.reduce((sum, item) => sum + lineAmount(item), 0));

  const rawDiscount =
    invoice.discountType === 'percent'
      ? (subtotal * Math.min(safe(invoice.discountValue), 100)) / 100
      : safe(invoice.discountValue);
  const discount = round2(Math.min(rawDiscount, subtotal));
  const factor = subtotal > 0 ? (subtotal - discount) / subtotal : 0;

  const byRate = new Map<number, number>();
  for (const item of invoice.items) {
    const rate = safe(item.taxRate);
    byRate.set(rate, (byRate.get(rate) ?? 0) + lineAmount(item) * factor);
  }

  const taxes: TaxLine[] = [...byRate.entries()]
    .filter(([rate, base]) => rate > 0 && base > 0)
    .sort(([a], [b]) => a - b)
    .map(([rate, base]) => ({ rate, base: round2(base), amount: round2((base * rate) / 100) }));

  const taxTotal = round2(taxes.reduce((sum, t) => sum + t.amount, 0));
  const shipping = round2(safe(invoice.shipping));
  const taxableBase = round2(subtotal - discount);
  const total = round2(taxableBase + taxTotal + shipping);

  return { subtotal, discount, taxableBase, taxes, taxTotal, shipping, total };
}

export function formatMoney(value: number, currency: CurrencyCode, locale = 'en-US'): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(value);
}

/** YYYY-MM-DD for a local date (not UTC, so it never jumps a day at midnight). */
export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function addDays(iso: string, days: number): string {
  const date = parseIsoDate(iso) ?? new Date();
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}

export function formatDate(iso: string, locale = 'en-GB'): string {
  const date = parseIsoDate(iso);
  return date ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date) : '—';
}

export function isOverdue(invoice: Pick<Invoice, 'dueDate' | 'status'>, today = new Date()): boolean {
  return invoice.status !== 'paid' && invoice.dueDate < toIsoDate(today);
}

/**
 * Next invoice number in the INV-<year>-<4 digits> series.
 * Looks at existing numbers so a deleted invoice never gives its number to a new one twice.
 */
export function nextInvoiceNumber(existing: readonly string[], today = new Date()): string {
  const year = today.getFullYear();
  const prefix = `INV-${year}-`;
  const max = existing
    .filter((n) => n.startsWith(prefix))
    .map((n) => Number.parseInt(n.slice(prefix.length), 10))
    .filter(Number.isFinite)
    .reduce((a, b) => Math.max(a, b), 0);
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
}

export function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function emptyItem(): LineItem {
  return { description: '', quantity: 1, unitPrice: 0, taxRate: 20 };
}

export function createInvoice(existingNumbers: readonly string[], today = new Date()): Invoice {
  const issueDate = toIsoDate(today);
  return {
    id: newId(),
    number: nextInvoiceNumber(existingNumbers, today),
    status: 'draft',
    issueDate,
    dueDate: addDays(issueDate, 14),
    currency: 'USD',
    from: { name: '', email: '', address: '' },
    to: { name: '', email: '', address: '' },
    items: [emptyItem()],
    discountType: 'percent',
    discountValue: 0,
    shipping: 0,
    notes: 'Thank you for your business. Payment is due within 14 days.',
    logo: null,
    updatedAt: today.toISOString(),
  };
}
