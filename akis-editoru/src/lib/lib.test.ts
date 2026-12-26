import { placeColumns } from '../components/scene/TableView';
import { EXAMPLES } from '../data/examples';
import { createRunner } from '../engine/runner';
import { flowOf, node } from '../test/flow';
import { flowToSvg } from './exportSvg';
import { fitText, textWidth, wrapText } from './measure';
import { sliderValue, ticks } from './scale';
import { loadFlow, saveFlow } from './storage';

it('shortens and wraps text to a width', () => {
  expect(fitText('short', 100, 12)).toBe('short');
  const cut = fitText('a rather long title for a node', 80, 12);
  expect(cut).toMatch(/…$/);
  expect(textWidth(cut, 12)).toBeLessThanOrEqual(80);
  const lines = wrapText('one two three four five six seven eight', 60, 12, 2);
  expect(lines).toHaveLength(2);
  expect(lines[1]).toMatch(/…$/);
});

it('gives table columns the width they need and leaves out what does not fit', () => {
  const table = { columns: ['date', 'n', 'a long column name', 'last'], rows: [['2026-03-01', 5, 'x', 'y']] };
  const all = placeColumns(table, table.rows, 400);
  expect(all).toHaveLength(4);
  expect(all[1]!.x).toBeGreaterThan(textWidth('2026-03-01', 12));
  expect(all.map((column) => column.right)).toEqual([false, true, false, false]);
  expect(placeColumns(table, table.rows, 160)).toHaveLength(2);
});

it('chooses round ticks that include zero', () => {
  expect(ticks(3, 47)).toEqual([0, 20, 40, 60]);
  expect(ticks(-5, 9)).toEqual([-5, 0, 5, 10]);
  expect(ticks(0, 0)).toEqual([0, 1]);
});

it('keeps slider values on the step grid and inside the limits', () => {
  expect(sliderValue(0.333, 0, 1, 0.1)).toBe(0.3);
  expect(sliderValue(2, 0, 12, 5)).toBe(12);
  expect(sliderValue(0.5, 5, 5, 1)).toBe(5);
  expect(sliderValue(0.5, 0, 10, 0)).toBe(5);
});

it('saves and loads the flow', () => {
  expect(loadFlow()).toBeNull();
  const flow = EXAMPLES[2]!.flow();
  expect(saveFlow(flow)).toBe(true);
  expect(loadFlow()).toEqual(flow);
});

describe('SVG export', () => {
  it('writes a valid picture with real colours', async () => {
    const flow = EXAMPLES[1]!.flow();
    const svg = await flowToSvg(flow, createRunner()(flow).results, () => '#123456');
    expect(svg).not.toContain('var(');
    const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
    expect(document.querySelector('parsererror')).toBeNull();
    expect(document.querySelectorAll('.node')).toHaveLength(flow.nodes.length);
    expect(document.documentElement.textContent).toContain('Sourdough');
  });
  it('escapes text from the user', async () => {
    const flow = flowOf([{ ...node('a', 'text'), label: '<script>x</script>' }]);
    expect(await flowToSvg(flow, new Map(), () => '#000')).not.toContain('<script>');
  });
});
