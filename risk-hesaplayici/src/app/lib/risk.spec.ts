import {
  DEFAULT_INPUT,
  TradeInput,
  calculate,
  directionOf,
  formatPrice,
  liquidationPrice,
  riskAmountOf,
  riskLadder,
  roundDownToStep,
  validateTrade,
} from './risk';

const base = (over: Partial<TradeInput> = {}): TradeInput => ({
  ...structuredClone(DEFAULT_INPUT),
  ...over,
});

describe('risk maths', () => {
  it('reads direction from where the stop is', () => {
    expect(directionOf(100, 95)).toBe('long');
    expect(directionOf(100, 105)).toBe('short');
  });

  it('turns percent or fixed risk into an amount', () => {
    expect(riskAmountOf({ balance: 10_000, riskMode: 'percent', riskValue: 1.5 })).toBe(150);
    expect(riskAmountOf({ balance: 10_000, riskMode: 'amount', riskValue: 75 })).toBe(75);
  });

  it('rounds quantity down to the exchange step without float noise', () => {
    expect(roundDownToStep(19.6175, 0.001)).toBe(19.617);
    expect(roundDownToStep(0.3, 0.1)).toBe(0.3);
    expect(roundDownToStep(7.9, 1)).toBe(7);
    expect(roundDownToStep(1.23456, 0)).toBe(1.23456);
  });

  it('sizes a plain trade without fees: risk / stop distance', () => {
    const r = calculate(
      base({
        balance: 1000,
        riskValue: 2,
        entry: 50_000,
        stop: 49_000,
        feePct: 0,
        qtyStep: 0,
        targets: [],
      }),
    );
    expect(r.riskAmount).toBe(20);
    expect(r.qty).toBeCloseTo(0.02, 10);
    expect(r.notional).toBeCloseTo(1000, 6);
    expect(r.stopDistancePct).toBeCloseTo(2, 10);
    expect(r.rewardRisk).toBeNull();
  });

  it('includes fees on both legs so a stop-out never loses more than planned', () => {
    const r = calculate(base());
    expect(r.rawQty).toBeCloseTo(100 / 5.0975, 8);
    expect(r.qty).toBe(19.617);
    expect(r.lossAtStop).toBeLessThanOrEqual(100);
    expect(r.lossAtStop).toBeGreaterThan(99.99);
    expect(r.margin).toBeCloseTo(392.34, 2);
  });

  it('computes R multiples, profit and weighted reward:risk over several targets', () => {
    const r = calculate(
      base({
        feePct: 0,
        qtyStep: 0,
        targets: [
          { price: 105, closePct: 50 },
          { price: 115, closePct: 50 },
        ],
      }),
    );
    expect(r.qty).toBeCloseTo(20, 10);
    expect(r.targets.map((t) => t.rMultiple)).toEqual([1, 3]);
    expect(r.targets[0].profit).toBeCloseTo(50, 8);
    expect(r.targets[1].profit).toBeCloseTo(150, 8);
    expect(r.rewardRisk).toBeCloseTo(2, 8);
  });

  it('works the same for shorts', () => {
    const r = calculate(
      base({
        entry: 100,
        stop: 104,
        feePct: 0,
        qtyStep: 0,
        targets: [{ price: 92, closePct: 100 }],
      }),
    );
    expect(r.direction).toBe('short');
    expect(r.qty).toBeCloseTo(25, 10);
    expect(r.rewardRisk).toBeCloseTo(2, 8);
    expect(r.liquidationPrice).toBeCloseTo(119.5, 8);
  });

  it('estimates liquidation and warns when the stop is past it', () => {
    expect(liquidationPrice(100, 1, 'long')).toBeNull();
    expect(liquidationPrice(100, 5, 'long')).toBeCloseTo(80.5, 8);
    const r = calculate(base({ leverage: 50, stop: 90, targets: [{ price: 130, closePct: 100 }] }));
    expect(r.warnings.some((w) => w.includes('liquidation'))).toBe(true);
  });

  it('warns about aggressive risk, poor R:R and too much margin', () => {
    const r = calculate(
      base({ riskValue: 5, stop: 99, leverage: 1, targets: [{ price: 100.5, closePct: 100 }] }),
    );
    expect(r.warnings.join(' ')).toContain('more than 2 %');
    expect(r.warnings.join(' ')).toContain('R:R below 1');
    expect(r.warnings.join(' ')).toContain('margin is larger');
  });

  it('builds a ladder of sizes for other risk levels', () => {
    const rows = riskLadder(base({ feePct: 0, qtyStep: 0 }), [0.5, 1, 2]);
    expect(rows.map((r) => r.qty)).toEqual([10, 20, 40]);
  });

  it('formats prices with enough precision for cheap and expensive assets', () => {
    expect(formatPrice(65_432.1)).toBe('65,432.1');
    expect(formatPrice(0.00001234)).toBe('0.00001234');
  });
});

describe('validateTrade', () => {
  it('accepts the default setup', () => {
    expect(validateTrade(base())).toEqual([]);
  });

  it('rejects impossible numbers', () => {
    const errors = validateTrade(
      base({ balance: 0, riskValue: 0, entry: 100, stop: 100, leverage: 0 }),
    );
    expect(errors).toContain('Account balance must be greater than 0.');
    expect(errors).toContain('Risk must be greater than 0.');
    expect(errors).toContain('Stop loss must differ from the entry price.');
    expect(errors).toContain('Leverage must be at least 1x.');
  });

  it('rejects a fixed risk above the balance', () => {
    expect(validateTrade(base({ riskMode: 'amount', riskValue: 20_000 }))).toContain(
      'Risk amount cannot be larger than the balance.',
    );
  });

  it('checks that targets are on the profit side and split to 100 %', () => {
    expect(validateTrade(base({ targets: [{ price: 90, closePct: 100 }] }))).toContain(
      'Target 1 must be above the entry for a long.',
    );
    expect(validateTrade(base({ targets: [{ price: 110, closePct: 60 }] }))[0]).toContain(
      'add up to 100 %',
    );
  });
});
