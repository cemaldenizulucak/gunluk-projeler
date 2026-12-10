import { useMemo, useState } from 'react';
import { useRepoFilter } from '../hooks/useRepoFilter';
import { filterRepos, languageOptions, type RepoSort } from '../lib/stats';
import type { GitHubRepo } from '../lib/types';
import { RepoCard } from './RepoCard';

const PAGE = 12;
const SORT_LABELS: Record<RepoSort, string> = {
  pushed: 'Recently updated',
  stars: 'Most stars',
  forks: 'Most forks',
  created: 'Newest',
  name: 'Name (A–Z)',
};

export function RepoList({ repos, truncated }: { repos: GitHubRepo[]; truncated: boolean }) {
  const [filter, update, reset] = useRepoFilter();
  const [shown, setShown] = useState(PAGE);
  const languages = useMemo(() => languageOptions(repos), [repos]);
  const list = useMemo(() => filterRepos(repos, filter), [repos, filter]);
  const visible = list.slice(0, shown);
  const set: typeof update = (p) => {
    setShown(PAGE);
    update(p);
  };

  return (
    <section aria-labelledby="repos-title" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 id="repos-title" className="text-lg font-semibold">
          Repositories <span className="tabular text-sm font-normal text-slate-500" aria-live="polite">({list.length} of {repos.length})</span>
        </h2>
        {truncated && <p className="text-xs text-amber-700 dark:text-amber-300">Showing the 500 most recently pushed repos.</p>}
      </div>

      <div className="card grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto]">
        <label className="sm:col-span-2 lg:col-span-1">
          <span className="label">Filter</span>
          <input type="search" className="field" placeholder="Name, description or topic" value={filter.query} onChange={(e) => set({ query: e.target.value })} />
        </label>
        <label>
          <span className="label">Language</span>
          <select className="field" value={filter.language} onChange={(e) => set({ language: e.target.value })}>
            <option value="">All languages</option>
            {languages.map((l) => (
              <option key={l} value={l}>{l}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="label">Sort</span>
          <select className="field" value={filter.sort} onChange={(e) => set({ sort: e.target.value as RepoSort })}>
            {Object.entries(SORT_LABELS).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-4 text-sm sm:col-span-2 lg:col-span-3">
          <label className="flex items-center gap-2">
            <input type="checkbox" className="accent-indigo-600" checked={filter.includeForks} onChange={(e) => set({ includeForks: e.target.checked })} />
            Include forks
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="accent-indigo-600" checked={filter.includeArchived} onChange={(e) => set({ includeArchived: e.target.checked })} />
            Include archived
          </label>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="card py-10 text-center text-sm text-slate-500">
          {repos.length === 0 ? (
            'This user has no public repositories yet.'
          ) : (
            <>
              No repositories match these filters.{' '}
              <button type="button" className="font-medium text-indigo-600 underline" onClick={reset}>
                Clear filters
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          <ul className="grid gap-3 sm:grid-cols-2">
            {visible.map((r) => (
              <li key={r.id}>
                <RepoCard repo={r} />
              </li>
            ))}
          </ul>
          {shown < list.length && (
            <div className="text-center">
              <button type="button" className="btn" onClick={() => setShown((s) => s + PAGE)}>
                Show more ({list.length - shown} left)
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
