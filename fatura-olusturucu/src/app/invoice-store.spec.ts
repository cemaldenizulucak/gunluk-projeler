import { TestBed } from '@angular/core/testing';
import { INVOICES_KEY, InvoiceStore } from './invoice-store';
import { createInvoice } from './lib/invoice';

describe('InvoiceStore', () => {
  beforeEach(() => localStorage.clear());

  const make = () => TestBed.inject(InvoiceStore);

  it('saves, updates and removes invoices in localStorage', () => {
    const store = make();
    const inv = createInvoice([]);
    store.save(inv);
    expect(store.invoices()).toHaveLength(1);
    store.save({ ...inv, status: 'paid' });
    expect(store.invoices()).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem(INVOICES_KEY)!)[0].status).toBe('paid');
    store.remove(inv.id);
    expect(store.invoices()).toEqual([]);
  });

  it('duplicates with a new id and the next number', () => {
    const store = make();
    const inv = store.save(createInvoice([]));
    const copy = store.duplicate({ ...inv, status: 'paid' });
    expect(copy.id).not.toBe(inv.id);
    expect(copy.number).not.toBe(inv.number);
    expect(copy.status).toBe('draft');
  });

  it('keeps seller details for a new blank invoice', () => {
    const store = make();
    const inv = createInvoice([]);
    store.save({ ...inv, from: { name: 'Studio', email: 'a@b.co', address: '' }, currency: 'EUR' });
    const blank = store.blank();
    expect(blank.from.name).toBe('Studio');
    expect(blank.currency).toBe('EUR');
    expect(blank.to.name).toBe('');
  });

  it('reports a storage error instead of losing state silently', () => {
    const store = make();
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceeded');
    });
    store.save(createInvoice([]));
    expect(store.storageError()).toContain('Could not save');
    expect(store.invoices()).toEqual([]);
    spy.mockRestore();
  });
});
