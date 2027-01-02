import { EXAMPLES } from '../data/examples';
import { circuitOf, MAIN, type Design } from '../engine/circuit';
import { formatDesign, fromLink, parseDesign, toLink } from './file';
import { load, save } from './storage';

const { design } = EXAMPLES.find((example) => example.id === 'counter')!;
const file = (circuits: object[]) => JSON.stringify({ app: 'latchwork', version: 1, circuits });
const circuit = (id: string, ...parts: string[]) => ({ id, name: id, wires: [], nodes: parts.map((part, i) => ({ id: `p${i}`, kind: 'part', part, x: 0, y: 0 })) });

describe('files and links', () => {
  it('bring a design back unchanged', async () => {
    expect(parseDesign(formatDesign(design))).toEqual(design);
    const link = await toLink(design, 'https://example.com/');
    expect(link.length).toBeLessThan(2500);
    expect(await fromLink(new URL(link).hash)).toEqual(design);
    expect(await fromLink('#other')).toBeNull();
    await expect(fromLink(new URL(link).hash.slice(0, 60))).rejects.toThrow('incomplete');
  });

  it('leave out parts that are not used', () => {
    const extra: Design = { circuits: { ...design.circuits, spare: { ...circuitOf(design, MAIN), id: 'spare' } } };
    expect(Object.keys(parseDesign(formatDesign(extra)).circuits)).not.toContain('spare');
  });

  it.each([
    ['not JSON', '{', 'not JSON'],
    ['something else', '{"a":1}', 'not a Latchwork circuit'],
    ['no main circuit', file([circuit('x')]), 'no main circuit'],
    ['a missing part', file([circuit('main', 'gone')]), 'part is missing'],
    ['a part inside itself', file([circuit('main', 'a'), circuit('a', 'b'), circuit('b', 'a')]), 'contains itself'],
    ['parts that double 40 times', file([circuit('main', 'c0'), ...Array.from({ length: 40 }, (_, i) => circuit(`c${i}`, ...(i < 39 ? [`c${i + 1}`, `c${i + 1}`] : [])))]), 'too large'],
  ])('refuse %s', (_, text, message) => {
    expect(() => parseDesign(text)).toThrow(message);
  });

  it('are saved in the browser together with the levels', () => {
    expect(load()).toBeNull();
    expect(save({ design, levels: new Map([['run', 1]]) })).toBe(true);
    expect(load()).toEqual({ design, levels: new Map([['run', 1]]) });
  });
});
