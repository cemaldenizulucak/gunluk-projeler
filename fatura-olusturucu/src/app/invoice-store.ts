import { Injectable, computed, signal } from '@angular/core';
import { Invoice, createInvoice, newId, nextInvoiceNumber } from './lib/invoice';
import { parseInvoices, readKey, toInvoice, writeKey } from './lib/storage';

export const INVOICES_KEY = 'invoice-generator.invoices';
export const DRAFT_KEY = 'invoice-generator.draft';
export const THEME_KEY = 'invoice-generator.theme';

export type Theme = 'light' | 'dark';

/** Saved invoices, the open draft and the theme, as signals backed by localStorage. */
@Injectable({ providedIn: 'root' })
export class InvoiceStore {
  private readonly _invoices = signal<Invoice[]>(parseInvoices(readKey(INVOICES_KEY)));
  readonly invoices = computed(() =>
    [...this._invoices()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  );
  readonly numbers = computed(() => this._invoices().map((i) => i.number));

  /** Last write failure, shown as a banner (e.g. a big logo filled the quota). */
  readonly storageError = signal<string | null>(null);

  readonly theme = signal<Theme>(this.initialTheme());

  has(id: string): boolean {
    return this._invoices().some((i) => i.id === id);
  }

  save(invoice: Invoice): Invoice {
    const saved = { ...invoice, updatedAt: new Date().toISOString() };
    const next = this.has(saved.id)
      ? this._invoices().map((i) => (i.id === saved.id ? saved : i))
      : [...this._invoices(), saved];
    if (this.persist(next)) this._invoices.set(next);
    return saved;
  }

  remove(id: string): void {
    const next = this._invoices().filter((i) => i.id !== id);
    if (this.persist(next)) this._invoices.set(next);
  }

  get(id: string): Invoice | undefined {
    return this._invoices().find((i) => i.id === id);
  }

  /** Copy with a fresh id and number, back to draft. Same client and lines. */
  duplicate(invoice: Invoice): Invoice {
    return {
      ...structuredClone(invoice),
      id: newId(),
      number: nextInvoiceNumber([...this.numbers(), invoice.number]),
      status: 'draft',
    };
  }

  /** Blank invoice that keeps the seller details and logo of the last one. */
  blank(): Invoice {
    const fresh = createInvoice(this.numbers());
    const last = this.invoices()[0];
    return last ? { ...fresh, from: { ...last.from }, logo: last.logo, currency: last.currency } : fresh;
  }

  loadDraft(): Invoice | null {
    const raw = readKey(DRAFT_KEY);
    if (!raw) return null;
    try {
      return toInvoice(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  saveDraft(invoice: Invoice): void {
    writeKey(DRAFT_KEY, JSON.stringify(invoice));
  }

  toggleTheme(): void {
    const next: Theme = this.theme() === 'dark' ? 'light' : 'dark';
    this.theme.set(next);
    writeKey(THEME_KEY, next);
  }

  private persist(list: Invoice[]): boolean {
    const ok = writeKey(INVOICES_KEY, JSON.stringify(list));
    this.storageError.set(
      ok ? null : 'Could not save: browser storage is full or blocked. Try a smaller logo.',
    );
    return ok;
  }

  private initialTheme(): Theme {
    const stored = readKey(THEME_KEY);
    if (stored === 'dark' || stored === 'light') return stored;
    return globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
}
