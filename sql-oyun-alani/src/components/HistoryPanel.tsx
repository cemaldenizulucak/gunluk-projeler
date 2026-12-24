import { useState } from 'react';
import { dbName } from '../data/databases';
import { formatMs } from '../lib/format';
import { useApp } from '../state/context';
import type { HistoryEntry } from '../state/store';

const TONE: Record<HistoryEntry['status'], string> = { ok: 'text-muted', error: 'text-bad', stopped: 'text-warn', draft: 'text-muted' };
const time = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function HistoryPanel({ onUse }: { onUse(entry: HistoryEntry): void }) {
  const history = useApp((s) => s.history);
  const clear = useApp((s) => s.clearHistory);
  const busy = useApp((s) => s.status !== 'idle');
  const [search, setSearch] = useState('');
  const shown = history.filter((entry) => entry.sql.toLowerCase().includes(search.trim().toLowerCase()));

  if (history.length === 0) return <p className="p-4 text-sm text-muted">Queries you run are listed here, on this device only.</p>;
  return (
    <div className="p-3">
      <div className="flex gap-2">
        <input type="search" aria-label="Search history" placeholder="Search" className="field min-w-0 flex-1" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button type="button" className="btn" onClick={clear}>Clear</button>
      </div>
      {shown.length === 0 && <p className="mt-3 text-sm text-muted">No query contains “{search}”.</p>}
      <ul className="mt-2">
        {shown.map((entry) => (
          <li key={entry.id}>
            <button type="button" disabled={busy} title="Add to the editor" onClick={() => onUse(entry)} className="w-full rounded-md px-2 py-2 text-left hover:bg-sunken">
              <code className="line-clamp-2 font-mono text-xs break-words">{entry.sql.replace(/\s+/g, ' ')}</code>
              <span className={`mt-0.5 block truncate text-xs ${TONE[entry.status]}`}>
                {entry.detail}{entry.status === 'ok' && `, ${formatMs(entry.ms)}`}
              </span>
              <span className="block text-xs text-muted">{dbName(entry.db)}, {time.format(entry.at)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
