import { useEffect, useState } from 'react';
import { EXAMPLES } from '../lib/examples';
import { relativeTime, searchHistory } from '../lib/history';
import type { HistoryEntry, RequestDraft } from '../lib/types';
import { MethodBadge } from './MethodBadge';
import { StatusBadge } from './StatusBadge';
import { TabPanel, Tabs } from './Tabs';

type STab = 'history' | 'examples';

interface Props {
  history: HistoryEntry[];
  onLoad: (draft: RequestDraft) => void;
  onDelete: (id: string) => void;
  onClear: () => void;
}

export function Sidebar({ history, onLoad, onDelete, onClear }: Props) {
  const [tab, setTab] = useState<STab>(history.length ? 'history' : 'examples');
  const [query, setQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => setNow(Date.now()), [history]);

  const shown = searchHistory(history, query);

  return (
    <aside className="card overflow-hidden" aria-label="Saved requests">
      <Tabs<STab>
        label="Sidebar"
        idPrefix="side"
        value={tab}
        onChange={setTab}
        items={[
          { id: 'history', label: 'History', badge: <span className="tabular text-xs text-slate-400">{history.length}</span> },
          { id: 'examples', label: 'Examples' },
        ]}
      />
      <TabPanel idPrefix="side" id="history" active={tab === 'history'}>
        {history.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Requests you send appear here, newest first. They stay after you close the page.
          </p>
        ) : (
          <div className="space-y-2">
            <input
              type="search"
              className="field"
              placeholder="Search: post users 404"
              aria-label="Search history"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {shown.length === 0 && <p className="text-sm text-slate-500">No request matches “{query}”.</p>}
            <ul className="-mx-1 max-h-[55vh] space-y-0.5 overflow-y-auto">
              {shown.map((e) => (
                <li key={e.id} className="group flex items-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800">
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-center gap-1 rounded-md px-1 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                    onClick={() => onLoad(e.request)}
                    title={e.request.url}
                  >
                    <MethodBadge method={e.request.method} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-mono text-xs">{shortUrl(e.request.url)}</span>
                      <span className="flex items-center gap-2 text-[11px] text-slate-400">
                        {e.status !== null ? (
                          <StatusBadge status={e.status} compact />
                        ) : (
                          <span className="text-rose-500">{e.error ?? 'error'}</span>
                        )}
                        {e.timeMs !== null && <span className="tabular">{Math.round(e.timeMs)} ms</span>}
                        <span>{relativeTime(e.at, now)}</span>
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost px-2 opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
                    aria-label={`Delete ${e.request.method} ${e.request.url} from history`}
                    onClick={() => onDelete(e.id)}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
            {confirmClear ? (
              <div className="flex items-center gap-2 text-sm">
                <span>Delete all {history.length}?</span>
                <button
                  type="button"
                  className="btn bg-rose-600 px-2 py-1 text-white hover:bg-rose-700"
                  onClick={() => {
                    onClear();
                    setConfirmClear(false);
                  }}
                >
                  Delete all
                </button>
                <button type="button" className="btn btn-ghost px-2 py-1" onClick={() => setConfirmClear(false)}>
                  Keep
                </button>
              </div>
            ) : (
              <button type="button" className="btn btn-ghost -ml-2 text-xs" onClick={() => setConfirmClear(true)}>
                Clear history
              </button>
            )}
          </div>
        )}
      </TabPanel>
      <TabPanel idPrefix="side" id="examples" active={tab === 'examples'}>
        <ul className="-mx-1 space-y-0.5">
          {EXAMPLES.map((ex) => (
            <li key={ex.name}>
              <button
                type="button"
                className="flex w-full items-center gap-1 rounded-md px-1 py-1.5 text-left outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-500 dark:hover:bg-slate-800"
                onClick={() => onLoad(ex.draft)}
              >
                <MethodBadge method={ex.draft.method} />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{ex.name}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">{ex.note}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-500">Free public APIs: JSONPlaceholder, DummyJSON and httpbin. No keys needed.</p>
      </TabPanel>
    </aside>
  );
}

function shortUrl(url: string): string {
  return url.replace(/^https?:\/\//, '');
}
