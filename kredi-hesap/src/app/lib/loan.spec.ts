import {
  LoanInput,
  addMonths,
  amortize,
  byYear,
  hasExtras,
  monthlyPayment,
  rateSensitivity,
  round2,
  savings,
  toCsv,
  withoutExtras,
} from './loan';

const base: LoanInput = {
  principal: 200_000,
  annualRate: 6,
  years: 30,
  startMonth: '2027-01',
  monthlyExtra: 0,
  extraFrom: 1,
  lumpSums: [],
  mode: 'shorten',
};
const sum = (xs: number[]) => round2(xs.reduce((a, b) => a + b, 0));

describe('monthlyPayment', () => {
  it('matches the textbook annuity values', () => {
    expect(round2(monthlyPayment(200_000, 6, 360))).toBe(1199.1);
    expect(round2(monthlyPayment(300_000, 6.5, 360))).toBe(1896.2);
    expect(round2(monthlyPayment(10_000, 12, 12))).toBe(888.49);
  });
  it('splits evenly at 0% and returns 0 for empty loans', () => {
    expect(monthlyPayment(12_000, 0, 24)).toBe(500);
    expect(monthlyPayment(0, 5, 12)).toBe(0);
    expect(monthlyPayment(1000, 5, 0)).toBe(0);
  });
});

describe('addMonths', () => {
  it('rolls over year ends', () => {
    expect(addMonths('2027-01', 0)).toBe('2027-01');
    expect(addMonths('2027-11', 2)).toBe('2028-01');
    expect(addMonths('2027-01', 359)).toBe('2056-12');
  });
});

describe('amortize', () => {
  it('repays exactly the principal over the full term with no extras', () => {
    const s = amortize(base);
    expect(s.months).toBe(360);
    expect(s.firstPayment).toBe(1199.1);
    expect(s.rows.at(-1)!.balance).toBe(0);
    expect(sum(s.rows.map((r) => r.principal))).toBe(200_000);
    expect(s.payoffMonth).toBe('2056-12');
    expect(s.totalInterest).toBeCloseTo(231_676, -1);
    expect(s.totalPaid).toBe(round2(200_000 + s.totalInterest));
  });

  it('first month interest is balance × monthly rate', () => {
    const r = amortize(base).rows[0];
    expect(r.interest).toBe(1000);
    expect(r.principal).toBe(199.1);
    expect(r.balance).toBe(199_800.9);
  });

  it('handles a 0% loan', () => {
    const s = amortize({ ...base, principal: 12_000, annualRate: 0, years: 1 });
    expect(s.months).toBe(12);
    expect(s.totalInterest).toBe(0);
    expect(s.rows.every((r) => r.payment === 1000)).toBe(true);
  });

  it('a monthly extra in shorten mode keeps the payment and finishes earlier', () => {
    const plain = amortize(base);
    const s = amortize({ ...base, monthlyExtra: 200 });
    expect(s.firstPayment).toBe(plain.firstPayment);
    expect(s.months).toBeLessThan(plain.months);
    expect(s.months).toBe(252); // closed form: -ln(1 - P·i/A) / ln(1+i) = 251.5;
    expect(s.totalInterest).toBeLessThan(plain.totalInterest);
    expect(round2(sum(s.rows.map((r) => r.principal)) + s.totalExtra)).toBe(200_000);
  });

  it('extraFrom delays the extra payments', () => {
    const s = amortize({ ...base, monthlyExtra: 100, extraFrom: 13 });
    expect(s.rows.slice(0, 12).every((r) => r.extra === 0)).toBe(true);
    expect(s.rows[12].extra).toBe(100);
  });

  it('lower mode keeps the end date and lowers the payment', () => {
    const s = amortize({ ...base, lumpSums: [{ month: 12, amount: 50_000 }], mode: 'lower' });
    expect(s.months).toBe(360);
    expect(s.lastPayment).toBeLessThan(s.firstPayment);
    expect(s.rows[12].payment).toBe(s.lastPayment);
    expect(s.rows.at(-1)!.balance).toBe(0);
  });

  it('caps a lump sum at the remaining balance and stops there', () => {
    const s = amortize({
      ...base,
      principal: 10_000,
      years: 5,
      lumpSums: [{ month: 3, amount: 1_000_000 }],
    });
    expect(s.months).toBe(3);
    expect(s.rows[2].balance).toBe(0);
    expect(s.totalExtra).toBeLessThan(10_000);
  });

  it('adds up two lump sums in the same month', () => {
    const s = amortize({
      ...base,
      lumpSums: [
        { month: 5, amount: 1000 },
        { month: 5, amount: 500 },
      ],
    });
    expect(s.rows[4].extra).toBe(1500);
  });
});

describe('helpers', () => {
  it('savings compares with and without extras', () => {
    const input = { ...base, monthlyExtra: 200 };
    const sv = savings(amortize(withoutExtras(input)), amortize(input));
    expect(sv.months).toBe(108);
    expect(sv.interest).toBeGreaterThan(50_000);
    expect(hasExtras(input)).toBe(true);
    expect(hasExtras(withoutExtras(input))).toBe(false);
  });

  it('byYear groups by calendar year, including a short first year', () => {
    const years = byYear(amortize({ ...base, startMonth: '2027-10' }).rows);
    expect(years[0]).toMatchObject({ year: 2027 });
    expect(years[0].rows).toHaveLength(3);
    expect(years[1].rows).toHaveLength(12);
    expect(years.at(-1)!.endBalance).toBe(0);
    expect(sum(years.map((y) => y.principal))).toBe(200_000);
  });

  it('rateSensitivity skips negative rates', () => {
    const r = rateSensitivity(200_000, 0.5, 30);
    expect(r.map((x) => x.rate)).toEqual([0, 0.5, 1, 1.5]);
    expect(rateSensitivity(200_000, 6, 30).find((x) => x.delta === 0)!.payment).toBe(1199.1);
  });

  it('toCsv writes a header and one line per payment', () => {
    const csv = toCsv(amortize({ ...base, principal: 12_000, annualRate: 0, years: 1 }).rows);
    const lines = csv.trim().split('\n');
    expect(lines).toHaveLength(13);
    expect(lines[0]).toBe('Payment,Month,Payment amount,Interest,Principal,Extra,Balance');
    expect(lines[1]).toBe('1,2027-01,1000.00,0.00,1000.00,0.00,11000.00');
  });
});
