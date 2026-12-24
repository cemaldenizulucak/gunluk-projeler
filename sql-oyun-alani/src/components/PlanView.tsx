import { buildPlan, type PlanNode, type PlanTone } from '../engine/plan';
import type { PlanRow } from '../engine/types';

const TONES: Record<PlanTone, { label: string; className: string }> = {
  good: { label: 'Uses an index', className: 'bg-accent-soft text-accent' },
  slow: { label: 'Reads everything', className: 'bg-warn-soft text-warn' },
  info: { label: 'Step', className: 'bg-sunken text-muted' },
};

function Node({ node }: { node: PlanNode }) {
  const tone = TONES[node.tone];
  return (
    <li>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-1.5">
        <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${tone.className}`}>{tone.label}</span>
        <code className="font-mono text-[13px]">{node.detail}</code>
        {node.note && <p className="basis-full text-sm text-muted">{node.note}</p>}
      </div>
      {node.children.length > 0 && (
        <ul className="ml-2 border-l border-line pl-4">
          {node.children.map((child) => <Node key={child.id} node={child} />)}
        </ul>
      )}
    </li>
  );
}

export function PlanView({ sql, plan }: { sql: string; plan: PlanRow[] }) {
  const nodes = buildPlan(plan);
  return (
    <div className="min-h-0 flex-1 overflow-auto p-4">
      <h2 className="font-semibold">How SQLite will run this</h2>
      <code className="mt-1 mb-3 block truncate font-mono text-xs text-muted">{sql.replace(/\s+/g, ' ')}</code>
      {nodes.length === 0 ? (
        <p className="text-sm text-muted">This statement has no query plan. Plans exist for statements that read tables.</p>
      ) : (
        <ul>{nodes.map((node) => <Node key={node.id} node={node} />)}</ul>
      )}
    </div>
  );
}
