import {
  addDays,
  calculateTotals,
  createInvoice,
  formatMoney,
  isOverdue,
  lineAmount,
  nextInvoiceNumber,
  round2,
  toIsoDate,
} from './invoice';

const base = { discountType: 'percent' as const, discountValue: 0, shipping: 0 };

describe('round2', () => {
  it('rounds half up without float drift', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(0.1 + 0.2)).toBe(0.3);
  });
});

describe('lineAmount', () => {
  it('multiplies quantity by price and ignores negatives', () => {
    expect(lineAmount({ description: '', quantity: 3, unitPrice: 19.99, taxRate: 0 })).toBe(59.97);
    expect(lineAmount({ description: '', quantity: -2, unitPrice: 10, taxRate: 0 })).toBe(0);
    expect(lineAmount({ description: '', quantity: NaN, unitPrice: 10, taxRate: 0 })).toBe(0);
  });
});

describe('calculateTotals', () => {
  it('sums lines and groups tax by rate', () => {
    const t = calculateTotals({
      ...base,
      items: [
        { description: 'A', quantity: 2, unitPrice: 100, taxRate: 20 },
        { description: 'B', quantity: 1, unitPrice: 50, taxRate: 10 },
        { description: 'C', quantity: 1, unitPrice: 30, taxRate: 20 },
      ],
    });
    expect(t.subtotal).toBe(280);
    expect(t.taxes).toEqual([
      { rate: 10, base: 50, amount: 5 },
      { rate: 20, base: 230, amount: 46 },
    ]);
    expect(t.taxTotal).toBe(51);
    expect(t.total).toBe(331);
  });

  it('applies a percent discount before tax', () => {
    const t = calculateTotals({
      ...base,
      discountValue: 10,
      items: [{ description: 'A', quantity: 1, unitPrice: 200, taxRate: 20 }],
    });
    expect(t.discount).toBe(20);
    expect(t.taxes[0]).toEqual({ rate: 20, base: 180, amount: 36 });
    expect(t.total).toBe(216);
  });

  it('spreads a fixed discount across tax rates proportionally', () => {
    const t = calculateTotals({
      ...base,
      discountType: 'amount',
      discountValue: 50,
      items: [
        { description: 'A', quantity: 1, unitPrice: 100, taxRate: 20 },
        { description: 'B', quantity: 1, unitPrice: 100, taxRate: 0 },
      ],
    });
    expect(t.discount).toBe(50);
    expect(t.taxableBase).toBe(150);
    expect(t.taxes).toEqual([{ rate: 20, base: 75, amount: 15 }]);
    expect(t.total).toBe(165);
  });

  it('never discounts more than the subtotal', () => {
    const fixed = calculateTotals({
      ...base,
      discountType: 'amount',
      discountValue: 999,
      items: [{ description: 'A', quantity: 1, unitPrice: 40, taxRate: 20 }],
    });
    expect(fixed.discount).toBe(40);
    expect(fixed.total).toBe(0);
    const pct = calculateTotals({ ...base, discountValue: 150, items: [{ description: 'A', quantity: 1, unitPrice: 40, taxRate: 0 }] });
    expect(pct.discount).toBe(40);
  });

  it('adds shipping after tax, untaxed', () => {
    const t = calculateTotals({ ...base, shipping: 12.5, items: [{ description: 'A', quantity: 1, unitPrice: 100, taxRate: 20 }] });
    expect(t.taxTotal).toBe(20);
    expect(t.total).toBe(132.5);
  });

  it('handles an empty invoice', () => {
    const t = calculateTotals({ ...base, discountValue: 10, items: [] });
    expect(t).toMatchObject({ subtotal: 0, discount: 0, taxTotal: 0, total: 0, taxes: [] });
  });
});

describe('nextInvoiceNumber', () => {
  const today = new Date(2026, 10, 30);
  it('starts the series for the year', () => {
    expect(nextInvoiceNumber([], today)).toBe('INV-2026-0001');
  });
  it('continues after the highest number and ignores other years and junk', () => {
    expect(nextInvoiceNumber(['INV-2026-0003', 'INV-2026-0010', 'INV-2025-0099', 'custom'], today)).toBe('INV-2026-0011');
  });
});

describe('dates', () => {
  it('adds days across a month end', () => {
    expect(addDays('2026-11-25', 14)).toBe('2026-12-09');
  });
  it('formats local dates as YYYY-MM-DD', () => {
    expect(toIsoDate(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
  it('marks unpaid invoices past due as overdue', () => {
    const today = new Date(2026, 10, 30);
    expect(isOverdue({ dueDate: '2026-11-29', status: 'sent' }, today)).toBe(true);
    expect(isOverdue({ dueDate: '2026-11-29', status: 'paid' }, today)).toBe(false);
    expect(isOverdue({ dueDate: '2026-11-30', status: 'draft' }, today)).toBe(false);
  });
});

describe('formatMoney', () => {
  it('uses the currency symbol', () => {
    expect(formatMoney(1234.5, 'USD')).toBe('$1,234.50');
    expect(formatMoney(10, 'EUR')).toBe('€10.00');
  });
});

describe('createInvoice', () => {
  it('creates a draft due in 14 days with one empty line', () => {
    const inv = createInvoice(['INV-2026-0001'], new Date(2026, 10, 30));
    expect(inv.number).toBe('INV-2026-0002');
    expect(inv.status).toBe('draft');
    expect(inv.issueDate).toBe('2026-11-30');
    expect(inv.dueDate).toBe('2026-12-14');
    expect(inv.items).toHaveLength(1);
  });
});
