import { DATA_END, generateOrders, rng, addDays } from './data';

describe('data', () => {
  it('rng is deterministic for a seed', () => {
    const a = rng(7);
    const b = rng(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it('generates the same orders every time, inside the date window', () => {
    const one = generateOrders(60);
    const two = generateOrders(60);
    expect(one).toEqual(two);
    expect(one.length).toBeGreaterThan(200);
    expect(one[0].date).toBe(addDays(DATA_END, -59));
    expect(one.at(-1)!.date).toBe(DATA_END);
    expect(new Set(one.map((o) => o.id)).size).toBe(one.length);
    expect(one.every((o) => o.amount > 0)).toBe(true);
  });

  it('addDays crosses month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});
