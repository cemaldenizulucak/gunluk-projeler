import type { Tool } from '../lib/tools';

const common = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

export function ToolIcon({ tool }: { tool: Tool }) {
  switch (tool) {
    case 'select':
      return <svg {...common}><path d="M5 3l14 8-6 2-2 6z" /></svg>;
    case 'pen':
      return <svg {...common}><path d="M4 20c4-1 5-6 8-9s6-5 8-7" /><path d="M16 4l4 4" /></svg>;
    case 'line':
      return <svg {...common}><path d="M5 19L19 5" /></svg>;
    case 'arrow':
      return <svg {...common}><path d="M5 19L19 5" /><path d="M10 5h9v9" /></svg>;
    case 'rect':
      return <svg {...common}><rect x="4" y="6" width="16" height="12" rx="1" /></svg>;
    case 'ellipse':
      return <svg {...common}><ellipse cx="12" cy="12" rx="8" ry="6" /></svg>;
    case 'eraser':
      return <svg {...common}><path d="M8 20h12" /><path d="M4 15l9-9 6 6-8 8H8z" /></svg>;
  }
}

export const UndoIcon = () => <svg {...common}><path d="M9 14L4 9l5-5" /><path d="M4 9h11a5 5 0 010 10h-3" /></svg>;
export const RedoIcon = () => <svg {...common}><path d="M15 14l5-5-5-5" /><path d="M20 9H9a5 5 0 000 10h3" /></svg>;
export const SunIcon = () => <svg {...common}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>;
export const MoonIcon = () => <svg {...common}><path d="M21 13A9 9 0 1111 3a7 7 0 0010 10z" /></svg>;
