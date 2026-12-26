import type { Flow, FlowEdge, FlowNode } from '../engine/graph';
import { defOf, type NodeType, type Params } from '../engine/nodes';
import { arrange } from '../flow/layout';

type NodeSpec = [id: string, type: NodeType, label: string, params?: Params];
/** 'orders > join' or, with port names, 'filter.rest > chart.in'. */
type WireSpec = string;

function build(specs: NodeSpec[], wires: WireSpec[]): Flow {
  const nodes: FlowNode[] = specs.map(([id, type, label, params]) => ({ id, type, label, x: 0, y: 0, params: { ...defOf(type).defaults, ...params } }));
  const edges = wires.map((wire, index): FlowEdge => {
    const [from = '', to = ''] = wire.split(' > ');
    const [source = '', sourcePort = 'out'] = from.split('.');
    const [target = '', targetPort = 'in'] = to.split('.');
    return { id: `e${index + 1}`, source, sourcePort, target, targetPort };
  });
  const flow = { nodes, edges };
  const positions = arrange(flow);
  return { nodes: nodes.map((node) => ({ ...node, ...positions.get(node.id)! })), edges };
}

export interface Example {
  id: string;
  title: string;
  detail: string;
  flow: () => Flow;
}

export const EXAMPLES: Example[] = [
  {
    id: 'rain',
    title: 'Do rainy days sell less?',
    detail: 'Join sales with weather and slide the rain limit',
    flow: () =>
      build(
        [
          ['sales', 'sample', 'Bakery sales', { set: 'sales' }],
          ['daily', 'group', 'Items per day', { by: 'date', kind: 'sum', of: 'qty' }],
          ['weather', 'sample', 'Daily weather', { set: 'weather' }],
          ['join', 'join', 'Add weather', { left: 'date', right: 'date' }],
          ['limit', 'number', 'Rain limit (mm)', { value: 1, min: 0, max: 12, step: 0.5 }],
          ['day', 'formula', 'Wet or dry', { name: 'day', formula: 'if(rain > x, "wet", "dry")' }],
          ['mean', 'group', 'Average per kind', { by: 'day', kind: 'average', of: 'qty' }],
          ['chart', 'chart', 'Items sold on a day', { kind: 'bar', x: 'day', y: 'qty' }],
          ['wet', 'filter', 'Only wet days', { column: 'day', op: '=', value: 'wet' }],
          ['list', 'preview', 'Wet days'],
          ['say', 'sentence', 'In words', { text: 'A day is wet with more than {a} mm of rain' }],
        ],
        ['sales > daily', 'daily > join', 'weather > join.other', 'join > day', 'limit > day.x', 'day > mean', 'mean > chart', 'day > wet', 'wet > list', 'limit > say.a'],
      ),
  },
  {
    id: 'margin',
    title: 'Which products earn the most?',
    detail: 'Profit per product, with the best ones on top',
    flow: () =>
      build(
        [
          ['sales', 'sample', 'Bakery sales', { set: 'sales' }],
          ['products', 'sample', 'Price list', { set: 'products' }],
          ['join', 'join', 'Add prices', { left: 'product', right: 'product' }],
          ['profit', 'formula', 'Profit', { name: 'profit', formula: 'qty * (price - cost)' }],
          ['group', 'group', 'Per product', { by: 'product', kind: 'sum', of: 'profit' }],
          ['keep', 'number', 'How many', { value: 5, min: 1, max: 9, step: 1 }],
          ['top', 'sort', 'Best first', { column: 'profit', direction: 'down', limit: 0 }],
          ['chart', 'chart', 'Profit by product', { kind: 'bar', x: 'product', y: 'profit' }],
          ['total', 'total', 'Add up', { kind: 'sum', of: 'profit' }],
          ['figure', 'figure', 'Profit of all products', { prefix: '€', suffix: '' }],
        ],
        ['sales > join', 'products > join.other', 'join > profit', 'profit > group', 'group > top', 'keep > top.limit', 'top > chart', 'group > total', 'total > figure'],
      ),
  },
  {
    id: 'price',
    title: 'Price with discount and tax',
    detail: 'Only numbers: three sliders and a sentence',
    flow: () =>
      build(
        [
          ['price', 'number', 'Price', { value: 240, min: 0, max: 500, step: 5 }],
          ['discount', 'number', 'Keep after discount', { value: 0.85, min: 0.5, max: 1, step: 0.05 }],
          ['tax', 'number', 'Tax factor', { value: 1.2, min: 1, max: 1.3, step: 0.01 }],
          ['net', 'math', 'After discount', { op: '*' }],
          ['gross', 'math', 'With tax', { op: '*' }],
          ['figure', 'figure', 'To pay', { prefix: '€', suffix: '' }],
          ['say', 'sentence', 'In words', { text: 'You pay €{b} instead of €{a}' }],
        ],
        ['price > net.a', 'discount > net.b', 'net > gross.a', 'tax > gross.b', 'gross > figure', 'price > say.a', 'gross > say.b'],
      ),
  },
];
