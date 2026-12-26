import { FlowScene } from '../components/scene/FlowScene';
import type { Flow } from '../engine/graph';
import type { Results } from '../engine/runner';
import { boundsOf, nodeRect } from '../flow/geometry';
import { FONT } from './measure';

const MARGIN = 32;

/**
 * Draws the flow with the same components as the canvas. Colours are written into the file, because
 * programs such as Inkscape do not know CSS variables. `react-dom/server` is only loaded when needed.
 */
export async function flowToSvg(flow: Flow, results: Results, color: (name: string) => string): Promise<string> {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const bounds = boundsOf(flow.nodes.map(nodeRect)) ?? { x: 0, y: 0, width: 200, height: 100 };
  const width = bounds.width + MARGIN * 2;
  const height = bounds.height + MARGIN * 2;
  const x = bounds.x - MARGIN;
  const y = bounds.y - MARGIN;
  const markup = renderToStaticMarkup(
    <svg xmlns="http://www.w3.org/2000/svg" width={width} height={height} viewBox={`${x} ${y} ${width} ${height}`} fontFamily={FONT}>
      <rect x={x} y={y} width={width} height={height} fill="var(--bg)" />
      <FlowScene flow={flow} results={results} />
    </svg>,
  );
  const names = new Map<string, string>();
  return markup.replace(/var\((--[a-z-]+)\)/g, (_, name: string) => {
    if (!names.has(name)) names.set(name, color(name));
    return names.get(name)!;
  });
}

export const currentColor = (name: string): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#808080';
