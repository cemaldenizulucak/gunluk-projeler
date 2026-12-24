import type { PlanRow } from './types';

export type PlanTone = 'good' | 'slow' | 'info';

export interface PlanNode {
  id: number;
  detail: string;
  tone: PlanTone;
  note: string | null;
  children: PlanNode[];
}

function describe(detail: string): { tone: PlanTone; note: string | null } {
  if (/USING AUTOMATIC .*INDEX/.test(detail)) {
    return { tone: 'slow', note: 'SQLite builds a temporary index on every run. A permanent index on these columns would save that work.' };
  }
  if (/^SEARCH .* USING INTEGER PRIMARY KEY/.test(detail)) return { tone: 'good', note: 'Direct lookup by primary key.' };
  if (/USING COVERING INDEX/.test(detail)) {
    return { tone: 'good', note: detail.startsWith('SCAN') ? 'Reads the whole index, but never touches the table.' : 'Answered from the index alone, without touching the table.' };
  }
  if (/^SEARCH .* USING INDEX/.test(detail)) return { tone: 'good', note: 'Jumps to the matching rows through an index.' };
  if (/^SCAN .* USING INDEX/.test(detail)) return { tone: 'info', note: 'Reads every row, in index order.' };
  if (/^SCAN \S+ VIRTUAL TABLE/.test(detail) || /^SCAN (CONSTANT ROW|\d+ CONSTANT ROWS?)/.test(detail)) return { tone: 'info', note: null };
  if (/^SCAN /.test(detail)) return { tone: 'slow', note: 'Reads every row. Fine for small tables or when all rows are needed; otherwise an index on the filtered or joined column helps.' };
  const sort = /USE TEMP B-TREE FOR (.+)/.exec(detail);
  if (sort) return { tone: 'info', note: `Collects rows in a temporary structure for ${sort[1]}. An index in that order can avoid it.` };
  return { tone: 'info', note: null };
}

/** EXPLAIN QUERY PLAN gives flat rows with parent ids; this rebuilds the tree and explains each step. */
export function buildPlan(rows: PlanRow[]): PlanNode[] {
  const roots: PlanNode[] = [];
  const nodes = new Map<number, PlanNode>();
  for (const row of rows) {
    const node: PlanNode = { id: row.id, detail: row.detail, ...describe(row.detail), children: [] };
    nodes.set(row.id, node);
    (nodes.get(row.parent)?.children ?? roots).push(node);
  }
  return roots;
}
