import { buildPlan } from './plan';

it('rebuilds the tree and judges each step', () => {
  const tree = buildPlan([
    { id: 2, parent: 0, detail: 'CO-ROUTINE x' },
    { id: 5, parent: 2, detail: 'SCAN orders' },
    { id: 9, parent: 0, detail: 'SEARCH o USING INDEX orders_by_customer (customer_id=?)' },
    { id: 12, parent: 0, detail: 'SEARCH c USING AUTOMATIC COVERING INDEX (id=?)' },
    { id: 14, parent: 0, detail: 'USE TEMP B-TREE FOR ORDER BY' },
  ]);
  expect(tree.map((n) => n.tone)).toEqual(['info', 'good', 'slow', 'info']);
  expect(tree[0]!.children[0]).toMatchObject({ detail: 'SCAN orders', tone: 'slow' });
  expect(tree[3]!.note).toContain('ORDER BY');
});
