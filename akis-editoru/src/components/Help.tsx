import { PortDot } from './PortDot';

const KEYS: [string, string][] = [
  ['Drag from a port', 'Connect; drop on empty space to add a node'],
  ['Double-click', 'Add a node here'],
  ['Shift and drag', 'Select several nodes'],
  ['Scroll', 'Move the view, with Ctrl zoom'],
  ['Arrow keys', 'Move the selected nodes'],
  ['Delete', 'Remove the selection'],
  ['Ctrl Z, Ctrl Y', 'Undo, redo'],
  ['Ctrl C, V, D', 'Copy, paste, duplicate'],
];

/** Opens with the browser's own popover, which also handles Escape and clicks outside. */
export function Help() {
  return (
    <div id="help" popover="auto" className="help space-y-4 rounded-lg border border-edge bg-panel p-4 text-sm text-ink shadow-xl">
      <div>
        <h2 className="text-base font-semibold">How it works</h2>
        <p className="mt-1 text-muted">Data flows through the wires from left to right. Click a node to change its settings and see its data. Results update as you edit.</p>
      </div>
      <ul className="space-y-1.5">
        <li className="flex items-center gap-2">
          <PortDot type="table" /> Table
        </li>
        <li className="flex items-center gap-2">
          <PortDot type="number" /> Number, also fits a text input
        </li>
        <li className="flex items-center gap-2">
          <PortDot type="text" /> Text
        </li>
      </ul>
      <dl className="space-y-2 border-t border-line pt-3">
        {KEYS.map(([key, action]) => (
          <div key={key}>
            <dt className="font-medium">{key}</dt>
            <dd className="text-muted">{action}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
