import { keyOf, parseRef, colName, colIndex, keyName } from './address';
import { calcOrder } from './calc-order';
import { FUNCTIONS } from './functions';
import { Sheet } from './sheet';
import { CellError, type Scalar } from './values';

const key = (name: string): number => {
  const { r, c } = parseRef(name)!;
  return keyOf(r, c);
};

function sheetOf(cells: Record<string, string>): Sheet {
  const sheet = new Sheet();
  sheet.set(Object.entries(cells).map(([name, raw]) => [key(name), raw] as const));
  return sheet;
}

const plain = (v: Scalar): unknown => (v instanceof CellError ? v.code : v);
/** Value of one formula, with optional cells around it. */
const calc = (formula: string, cells: Record<string, string> = {}): unknown =>
  plain(sheetOf({ ...cells, Z200: formula }).value(key('Z200')));

describe('addresses', () => {
  it('converts column names both ways', () => {
    expect([0, 25, 26, 701, 702].map(colName)).toEqual(['A', 'Z', 'AA', 'ZZ', 'AAA']);
    for (const n of [0, 25, 26, 701, 702]) expect(colIndex(colName(n))).toBe(n);
  });
});

describe('formulas', () => {
  it.each([
    ['=1+2*3', 7],
    ['=(1+2)*3', 9],
    ['=10-4-3', 3],
    ['=2^3^2', 64],
    ['=-2^2', 4],
    ['=50%*8', 4],
    ['=-5%', -0.05],
    ['="a"&1+1', 'a2'],
    ['="say ""hi"""', 'say "hi"'],
    ['=1<2', true],
    ['="B"="b"', true],
    ['=0.1+0.2=0.3', true],
    ['=1.5e3', 1500],
    ['=sum(1; 2, 3)', 6],
  ])('%s → %s', (formula, expected) => {
    expect(calc(formula)).toEqual(expected);
  });

  it.each([
    ['=1+', '#ERROR!'],
    ['=SUM(1', '#ERROR!'],
    ['="open', '#ERROR!'],
    ['=1 2', '#ERROR!'],
    ['=A1:', '#ERROR!'],
    ['=1/0', '#DIV/0!'],
    ['=NOPE(1)', '#NAME?'],
    ['=constructor(1)', '#NAME?'],
    ['=hello', '#NAME?'],
    ['=AA1', '#REF!'],
    ['=A201', '#REF!'],
    ['="x"*2', '#VALUE!'],
    ['=A1:A3+1', '#VALUE!'],
    ['=SQRT(-1)', '#NUM!'],
    ['=ROUND()', '#VALUE!'],
  ])('%s gives %s', (formula, code) => {
    expect(calc(formula)).toBe(code);
  });

  it('rejects absurd nesting instead of overflowing the stack', () => {
    expect(calc('=' + '('.repeat(5000) + '1' + ')'.repeat(5000))).toBe('#ERROR!');
  });

  it('treats an empty cell as 0, "" or nothing, depending on use', () => {
    expect(calc('=A1')).toBe(0);
    expect(calc('=A1+1')).toBe(1);
    expect(calc('=A1&"x"')).toBe('x');
    expect(calc('=A1=""')).toBe(true);
  });

  it('reads typed input as numbers, text or booleans', () => {
    const s = sheetOf({ A1: '1,234.5', A2: '12%', A3: "'007", A4: 'true', A5: '1,2', A6: '$5' });
    expect(['A1', 'A2', 'A3', 'A4', 'A5', 'A6'].map((n) => s.value(key(n)))).toEqual([
      1234.5,
      0.12,
      '007',
      true,
      '1,2',
      5,
    ]);
  });
});

describe('functions', () => {
  const data = {
    A1: 'Fig',
    B1: '4',
    C1: 'fruit',
    A2: 'Kale',
    B2: '10',
    C2: 'veg',
    A3: 'Plum',
    B3: 'n/a',
    C3: 'fruit',
    A4: 'Pear',
    B4: '7',
    C4: 'Fruit',
  };

  it.each([
    ['=SUM(B1:B5)', 21],
    ['=AVERAGE(B1:B5)', 7],
    ['=MIN(B1:B5)', 4],
    ['=MAX(B1:B5, 11)', 11],
    ['=MAX(E1:E5)', 0],
    ['=MEDIAN(B1:B4)', 7],
    ['=STDEV(B1:B4)', 3],
    ['=PRODUCT(B1:B2)', 40],
    ['=COUNT(B1:B5)', 3],
    ['=COUNTA(B1:B5)', 4],
    ['=COUNTIF(C1:C4,"fruit")', 3],
    ['=COUNTIF(A1:A4,"p*")', 2],
    ['=COUNTIF(B1:B4,">=7")', 2],
    ['=COUNTIF(C1:C4,"<>fruit")', 1],
    ['=SUMIF(C1:C4,"fruit",B1:B4)', 11],
    ['=AVERAGEIF(B1:B4,">4")', 8.5],
    ['=SUMIF(C1:C4,"fruit",B1:B2)', '#VALUE!'],
    ['=VLOOKUP("plum",A1:C4,3)', 'fruit'],
    ['=VLOOKUP("nope",A1:C4,3)', '#N/A'],
    ['=VLOOKUP("Fig",A1:C4,4)', '#REF!'],
    ['=MATCH("Pear",A1:A4)', 4],
    ['=INDEX(A1:C4,2,3)', 'veg'],
    ['=INDEX(A1:C1,3)', 'fruit'],
    ['=ROUND(1.005,2)', 1.01],
    ['=ROUND(-2.5)', -3],
    ['=ROUND(1234,-2)', 1200],
    ['=ROUNDUP(1.21,1)', 1.3],
    ['=ROUNDDOWN(-1.29,1)', -1.2],
    ['=INT(-1.5)', -2],
    ['=MOD(-7,3)', 2],
    ['=IF(1>2,"a","b")', 'b'],
    ['=IF(TRUE,1,1/0)', 1],
    ['=IFERROR(1/0,"none")', 'none'],
    ['=IFERROR(NOPE(),2)', 2],
    ['=AND(1,TRUE,2>1)', true],
    ['=OR(FALSE,0)', false],
    ['=NOT(FALSE)', true],
    ['=CONCAT(A1:A2,"!")', 'FigKale!'],
    ['=LEFT("sheet",2)&RIGHT("sheet",2)&MID("sheet",3,1)', 'shete'],
    ['=TRIM("  a   b ")', 'a b'],
    ['=LEN(UPPER("abc"))', 3],
    ['=ROUND(PMT(5%/12,360,-100000),2)', 536.82],
    ['=PMT(0,10,-100)', 10],
  ])('%s → %s', (formula, expected) => {
    expect(calc(formula, data)).toEqual(expected);
  });

  it('finds the band for an approximate lookup', () => {
    const bands = { A1: '0', B1: 'F', A2: '60', B2: 'D', A3: '90', B3: 'A' };
    expect(calc('=VLOOKUP(75,A1:B3,2,TRUE)', bands)).toBe('D');
    expect(calc('=VLOOKUP(90,A1:B3,2,TRUE)', bands)).toBe('A');
    expect(calc('=VLOOKUP(-1,A1:B3,2,TRUE)', bands)).toBe('#N/A');
  });

  it('passes errors on, except where they are counted or handled', () => {
    const cells = { A1: '1', A2: '=1/0' };
    expect(calc('=SUM(A1:A2)', cells)).toBe('#DIV/0!');
    expect(calc('=COUNT(A1:A2)', cells)).toBe(1);
    expect(calc('=IFERROR(SUM(A1:A2),0)', cells)).toBe(0);
  });

  it('documents every function', () => {
    for (const spec of Object.values(FUNCTIONS)) {
      expect(spec.help).not.toBe('');
      expect(spec.max).toBeGreaterThanOrEqual(spec.min);
    }
  });
});

describe('calculation order', () => {
  it('puts dependencies first and reports cycles', () => {
    const graph: Record<number, number[]> = {
      1: [2, 3],
      2: [3],
      3: [],
      4: [5],
      5: [4],
      6: [4],
      7: [7],
    };
    const { order, cyclic } = calcOrder(Object.keys(graph).map(Number), (k) => graph[k]);
    expect(order).toHaveLength(7);
    for (const [k, deps] of Object.entries(graph)) {
      for (const d of deps)
        if (!cyclic.has(d)) expect(order.indexOf(d)).toBeLessThan(order.indexOf(Number(k)));
    }
    expect([...cyclic].sort()).toEqual([4, 5, 7]);
  });
});

describe('recalculation', () => {
  it('runs only the formulas an edit can affect, in order', () => {
    const s = sheetOf({
      A1: '1',
      B1: '=A1*2',
      C1: '=B1+D1',
      D1: '=A1+1',
      E1: '=SUM(A5:A9)',
      F1: '=E1',
    });
    const report = s.set([[key('A1'), '5']]);
    expect(report.formulas).toBe(5);
    expect(report.order.map(keyName).sort()).toEqual(['B1', 'C1', 'D1']);
    expect(report.order.at(-1)).toBe(key('C1'));
    expect(s.value(key('C1'))).toBe(16);
  });

  it('notices edits inside a range, including cells that were empty', () => {
    const s = sheetOf({ A1: '1', B1: '=SUM(A1:A9)' });
    expect(s.set([[key('A7'), '4']]).order).toEqual([key('B1')]);
    expect(s.value(key('B1'))).toBe(5);
  });

  it('drops old dependencies when a formula changes', () => {
    const s = sheetOf({ A1: '1', A2: '2', B1: '=A1' });
    s.set([[key('B1'), '=A2']]);
    expect(s.set([[key('A1'), '9']]).order).toEqual([]);
    expect(s.dependents(key('A1'))).toEqual([]);
    expect(s.dependents(key('A2'))).toEqual([key('B1')]);
  });

  it('marks a circular reference and recovers when it is broken', () => {
    const s = sheetOf({ A1: '=B1', B1: '=C1+1', C1: '=A1', D1: '=IFERROR(A1,"loop")', E1: '=E1' });
    for (const n of ['A1', 'B1', 'C1', 'E1']) expect(plain(s.value(key(n)))).toBe('#CYCLE!');
    expect(s.value(key('D1'))).toBe('loop');
    s.set([[key('C1'), '5']]);
    expect(['A1', 'B1', 'D1'].map((n) => s.value(key(n)))).toEqual([6, 6, 6]);
  });

  it('handles a chain through every cell of the sheet', () => {
    const cells: [number, string][] = [[0, '1']];
    for (let k = 1; k < 5200; k++) cells.push([k, `=${keyName(k - 1)}+1`]);
    const s = new Sheet();
    s.set(cells);
    expect(s.value(5199)).toBe(5200);
    expect(s.set([[0, '11']]).order).toHaveLength(5199);
    expect(s.value(5199)).toBe(5210);
  });

  it('gives the same result as a full recalculation after any series of edits', () => {
    // Small seeded generator, so a failure can be repeated.
    let seed = 20261223;
    const rnd = (n: number): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor((seed / 2 ** 32) * n);
    };
    const cell = (): string => keyName(keyOf(rnd(6), rnd(5)));
    const content = (): string =>
      [
        () => '',
        () => String(rnd(20) - 5),
        () => `=${cell()}+${cell()}`,
        () => `=SUM(${cell()}:${cell()})`,
        () => `=IFERROR(${cell()}/${cell()},${cell()})`,
        () => `=IF(${cell()}>3,${cell()},"low")`,
      ][rnd(6)]();

    let cycles = 0;
    for (let round = 0; round < 40; round++) {
      const live = new Sheet();
      for (let step = 0; step < 40; step++) {
        live.set(Array.from({ length: 1 + rnd(3) }, () => [key(cell()), content()] as const));
        const fresh = new Sheet();
        fresh.set(live.keys().map((k) => [k, live.raw(k)] as const));
        for (const k of live.keys()) {
          expect(plain(live.value(k)), `${keyName(k)} ${live.raw(k)}`).toEqual(
            plain(fresh.value(k)),
          );
          if (plain(live.value(k)) === '#CYCLE!') cycles++;
        }
      }
    }
    expect(cycles).toBeGreaterThan(0); // the test did reach the hard case
  });
});
