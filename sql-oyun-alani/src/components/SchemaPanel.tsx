import { useState } from 'react';
import { identifier } from '../engine/tokenizer';
import type { TableInfo } from '../engine/types';
import { formatCount } from '../lib/format';
import { useApp } from '../state/context';
import { Icon } from './Icon';

function TableItem({ table, onInsert, onPreview }: { table: TableInfo; onInsert(text: string): void; onPreview(table: string): void }) {
  const [open, setOpen] = useState(true);
  return (
    <li className="border-b border-line last:border-0">
      <div className="flex items-center gap-1 px-2 py-1.5">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-w-0 flex-1 items-center gap-1.5 rounded px-1 py-0.5 text-left hover:bg-sunken">
          <Icon name="chevron" className={`size-3 transition-transform ${open ? 'rotate-90' : ''}`} />
          <Icon name={table.kind} className="size-3.5 text-accent" />
          <span className="truncate font-mono text-[13px] font-semibold">{table.name}</span>
          <span className="ml-auto pl-2 text-xs text-muted tabular">{table.rowCount === null ? 'view' : formatCount(table.rowCount)}</span>
        </button>
        <button type="button" className="rounded px-1.5 py-0.5 text-xs font-medium text-accent hover:bg-accent-soft" aria-label={`Show rows of ${table.name}`} onClick={() => onPreview(table.name)}>
          Show
        </button>
      </div>
      {open && (
        <ul className="pb-2 pl-5">
          {table.columns.map((column) => (
            <li key={column.name}>
              <button
                type="button"
                title={`Insert ${column.name} into the editor`}
                onClick={() => onInsert(identifier(column.name))}
                className="flex w-full items-baseline gap-2 rounded px-2 py-0.5 text-left font-mono text-xs hover:bg-sunken"
              >
                <span className={column.pk ? 'font-semibold' : ''}>{column.name}</span>
                {column.pk && <span className="text-accent">key</span>}
                {column.ref && <span className="truncate text-muted">→ {column.ref.table}</span>}
                <span className="ml-auto pr-1 text-muted">{column.type.toLowerCase()}</span>
              </button>
            </li>
          ))}
          {table.indexes.map((index) => (
            <li key={index.name} className="px-2 py-0.5 font-mono text-xs text-muted">
              {index.unique ? 'unique index' : 'index'} ({index.columns.join(', ')})
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function SchemaPanel({ onInsert, onPreview }: { onInsert(text: string): void; onPreview(table: string): void }) {
  const tables = useApp((s) => s.schema.tables);
  const status = useApp((s) => s.status);
  if (status === 'loading') return <p className="p-4 text-sm text-muted">Opening the database…</p>;
  if (tables.length === 0) {
    return <p className="p-4 text-sm text-muted">No tables yet. Import a CSV, open a .sqlite file, or run CREATE TABLE.</p>;
  }
  return <ul>{tables.map((table) => <TableItem key={table.name} table={table} onInsert={onInsert} onPreview={onPreview} />)}</ul>;
}
