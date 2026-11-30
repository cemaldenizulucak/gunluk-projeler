import { createInvoice } from './invoice';
import { parseInvoices, toInvoice } from './storage';

describe('parseInvoices', () => {
  it('returns [] for missing, broken or non-array data', () => {
    expect(parseInvoices(null)).toEqual([]);
    expect(parseInvoices('{not json')).toEqual([]);
    expect(parseInvoices('{"a":1}')).toEqual([]);
  });

  it('round-trips a valid invoice', () => {
    const inv = createInvoice([]);
    expect(parseInvoices(JSON.stringify([inv]))).toEqual([inv]);
  });

  it('drops records without id/number and repairs bad fields', () => {
    const list = parseInvoices(
      JSON.stringify([
        { nope: true },
        { id: 'x', number: 'INV-1', currency: 'XYZ', status: 'lost', items: [{ quantity: '3' }], logo: 'javascript:alert(1)' },
      ]),
    );
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ currency: 'USD', status: 'draft', logo: null });
    expect(list[0].items[0]).toEqual({ description: '', quantity: 0, unitPrice: 0, taxRate: 0 });
  });
});

describe('toInvoice', () => {
  it('rejects non-objects', () => {
    expect(toInvoice('hi')).toBeNull();
    expect(toInvoice(null)).toBeNull();
  });
});
