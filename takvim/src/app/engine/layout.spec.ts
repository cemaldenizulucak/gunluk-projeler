import { layoutDay, layoutLanes, Span } from './layout';

const span = (id: string, from: number, to: number): Span => ({ id, from, to });

describe('layoutDay', () => {
  it('gives a lone block the full width', () => {
    expect(layoutDay([span('a', 0, 60), span('b', 60, 90)]).get('b')).toEqual({
      col: 0,
      cols: 1,
      width: 1,
    });
  });

  it('reuses a free column and grows into empty space', () => {
    const slots = layoutDay([
      span('long', 0, 300),
      span('b', 0, 60),
      span('c', 30, 90),
      span('d', 200, 260),
    ]);
    expect(slots.get('d')).toEqual({ col: 1, cols: 3, width: 2 });
    expect(slots.get('c')).toEqual({ col: 2, cols: 3, width: 1 });
  });

  it('never lets two blocks share space, on 300 random days', () => {
    let seed = 11;
    const r = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let i = 0; i < 300; i++) {
      const spans = Array.from({ length: 2 + r(12) }, (_, k) => {
        const from = r(1300);
        return span(`${k}`, from, from + 15 + r(200));
      });
      const slots = layoutDay(spans);
      for (const a of spans)
        for (const b of spans) {
          if (a.id >= b.id || a.from >= b.to || b.from >= a.to) continue;
          const x = slots.get(a.id)!;
          const y = slots.get(b.id)!;
          expect(x.cols).toBe(y.cols);
          expect(x.col + x.width <= y.col || y.col + y.width <= x.col).toBe(true);
        }
      // Not wider than needed: a group has as many columns as its busiest moment.
      const busiest = Math.max(
        ...spans.map((a) => spans.filter((b) => b.from <= a.from && b.to > a.from).length),
      );
      expect(Math.max(...[...slots.values()].map((s) => s.cols))).toBe(busiest);
    }
  });
});

it('layoutLanes puts long bars first and fills gaps', () => {
  const lanes = layoutLanes([
    span('a', 0, 1),
    span('trip', 0, 6),
    span('b', 2, 2),
    span('c', 1, 1),
  ]);
  expect(Object.fromEntries(lanes)).toEqual({ trip: 0, a: 1, b: 1, c: 2 });
});
