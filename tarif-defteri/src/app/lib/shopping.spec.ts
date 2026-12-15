import { addToList, formatItem, listAsText, sortList } from './shopping';
import { Ingredient } from './types';

const ing = (amount: number | null, unit: string, name: string): Ingredient => ({
  amount,
  unit,
  name,
});

describe('addToList', () => {
  it('scales amounts and merges the same ingredient across recipes and units', () => {
    let list = addToList([], [ing(200, 'g', 'flour'), ing(2, '', 'eggs')], 2, 'Cake');
    list = addToList(list, [ing(0.5, 'kg', 'Flour'), ing(1, '', 'egg')], 1, 'Bread');
    expect(list).toHaveLength(2);
    expect(formatItem(list[0])).toBe('900 g flour');
    expect(formatItem(list[1])).toBe('5 eggs');
    expect(list[0].sources).toEqual(['Cake', 'Bread']);
  });

  it('keeps incompatible units apart and lines without amounts once', () => {
    let list = addToList([], [ing(1, 'cup', 'milk'), ing(null, '', 'Salt')], 1, 'A');
    list = addToList(list, [ing(200, 'ml', 'milk'), ing(null, '', 'salt')], 1, 'B');
    expect(list.map(formatItem)).toEqual(['1 cup milk', 'Salt', '200 ml milk']);
  });

  it('does not mutate the old list and un-ticks a merged item', () => {
    const first = addToList([], [ing(1, '', 'lemon')], 1, 'A');
    first[0].checked = true;
    const next = addToList(first, [ing(1, '', 'lemon')], 1, 'B');
    expect(first[0].amount).toBe(1);
    expect(next[0]).toMatchObject({ amount: 2, checked: false });
  });

  it('shows big amounts in a bigger unit', () => {
    const list = addToList([], [ing(800, 'ml', 'stock')], 2, 'Soup');
    expect(formatItem(list[0])).toBe('1.6 l stock');
  });
});

describe('sortList / listAsText', () => {
  it('puts what is still to buy first', () => {
    const list = addToList([], [ing(1, '', 'b'), ing(1, '', 'a'), ing(1, '', 'c')], 1, 'X');
    list[1].checked = true;
    expect(sortList(list).map((i) => i.name)).toEqual(['b', 'c', 'a']);
    expect(listAsText(list)).toBe('[ ] 1 b\n[ ] 1 c\n[x] 1 a');
  });
});
