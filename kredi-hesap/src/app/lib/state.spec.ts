import { currentMonth, defaultState, fromHash, parseScenarios, parseState, toHash } from './state';
import { compact, niceTicks, points } from './chart';
import { duration, money, monthLabel } from './format';

describe('state', () => {
  it('accepts the default state', () => {
    expect(parseState(defaultState())).toEqual(defaultState());
  });

  it('rejects out-of-range or malformed values', () => {
    const d = defaultState();
    expect(parseState(null)).toBeNull();
    expect(parseState('x')).toBeNull();
    expect(parseState({ ...d, principal: -5 })).toBeNull();
    expect(parseState({ ...d, annualRate: 99 })).toBeNull();
    expect(parseState({ ...d, years: 2.5 })).toBeNull();
    expect(parseState({ ...d, startMonth: '2027-13' })).toBeNull();
    expect(parseState({ ...d, currency: 'XYZ' })).toBeNull();
    expect(parseState({ ...d, mode: 'other' })).toBeNull();
    expect(parseState({ ...d, lumpSums: [{ month: 999, amount: 10 }] })).toBeNull();
    expect(parseState({ ...d, extraFrom: 0 })).toBeNull();
  });

  it('fills optional fields with defaults', () => {
    const s = parseState({ principal: 1000, annualRate: 5, years: 2, startMonth: '2027-05' });
    expect(s).toMatchObject({
      monthlyExtra: 0,
      extraFrom: 1,
      lumpSums: [],
      mode: 'shorten',
      currency: 'USD',
    });
  });

  it('round-trips through a share link', () => {
    const s = {
      ...defaultState(),
      monthlyExtra: 150,
      extraFrom: 6,
      mode: 'lower' as const,
      currency: 'EUR' as const,
      lumpSums: [
        { month: 12, amount: 5000 },
        { month: 36, amount: 2500 },
      ],
    };
    const hash = toHash(s);
    expect(hash).toContain('l=12%3A5000%2C36%3A2500');
    expect(fromHash(hash)).toEqual(s);
    expect(fromHash('')).toBeNull();
    expect(fromHash('#p=abc&r=5&y=30&s=2027-01')).toBeNull();
  });

  it('keeps only valid scenarios', () => {
    const good = { id: 'a', name: '  15 yrs ', state: defaultState() };
    expect(
      parseScenarios([
        good,
        { id: 'b', name: '', state: defaultState() },
        { id: 'c', name: 'x', state: {} },
        7,
      ]),
    ).toEqual([{ ...good, name: '15 yrs' }]);
    expect(parseScenarios('nope')).toEqual([]);
  });

  it('currentMonth is next month', () => {
    expect(currentMonth(new Date(2026, 11, 20))).toBe('2027-01');
    expect(currentMonth(new Date(2027, 4, 3))).toBe('2027-06');
  });
});

describe('chart and format helpers', () => {
  it('builds points starting at the principal', () => {
    const p = points(1000, [
      {
        n: 1,
        month: '2027-01',
        payment: 510,
        interest: 10,
        principal: 500,
        extra: 0,
        balance: 500,
      },
      { n: 2, month: '2027-02', payment: 505, interest: 5, principal: 500, extra: 0, balance: 0 },
    ]);
    expect(p).toEqual([
      { n: 0, balance: 1000, cumInterest: 0 },
      { n: 1, balance: 500, cumInterest: 10 },
      { n: 2, balance: 0, cumInterest: 15 },
    ]);
  });

  it('niceTicks rounds the axis up', () => {
    expect(niceTicks(347_000)).toEqual([0, 100_000, 200_000, 300_000, 400_000]);
    expect(niceTicks(0)).toEqual([0]);
    expect(compact(1_250_000)).toBe('1.25M');
    expect(compact(40_000)).toBe('40k');
  });

  it('formats money, months and durations', () => {
    expect(money(1199.1, 'USD')).toBe('$1,199.10');
    expect(money(1234.5, 'EUR', false)).toBe('€1,235');
    expect(monthLabel('2056-12')).toBe('Dec 2056');
    expect(duration(74)).toBe('6 yrs 2 mos');
    expect(duration(12)).toBe('1 yr');
    expect(duration(1)).toBe('1 mo');
  });
});
