import { parsePlans, plansToCsv, toPlan } from './history';
import { DEFAULT_INPUT, calculate } from './risk';

describe('saved plans', () => {
  const plan = toPlan(' eth ', 'USD', DEFAULT_INPUT, calculate(DEFAULT_INPUT));

  it('creates a plan with a clean symbol and a summary', () => {
    expect(plan.symbol).toBe('ETH');
    expect(plan.summary.direction).toBe('long');
    expect(plan.summary.qty).toBe(19.617);
    expect(plan.input).not.toBe(DEFAULT_INPUT);
  });

  it('round-trips through JSON and drops broken rows', () => {
    const raw = JSON.stringify([
      plan,
      { id: 1 },
      null,
      { ...plan, input: { ...plan.input, entry: 'x' } },
    ]);
    expect(parsePlans(raw)).toEqual([plan]);
    expect(parsePlans('not json')).toEqual([]);
    expect(parsePlans('{"a":1}')).toEqual([]);
    expect(parsePlans(null)).toEqual([]);
  });

  it('exports CSV with a header and quoted cells when needed', () => {
    const csv = plansToCsv([{ ...plan, symbol: 'BTC, perp' }]).split('\n');
    expect(csv[0]).toBe(
      'saved_at,symbol,direction,entry,stop,targets,quantity,risk,currency,reward_risk,leverage',
    );
    expect(csv[1]).toContain('"BTC, perp",long,100,95,110@100%,19.617,100,USD,1.94,5');
  });
});
