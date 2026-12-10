import { useSearchParams } from 'react-router';
import { DEFAULT_FILTER, type RepoFilter, type RepoSort } from '../lib/stats';

const SORTS: RepoSort[] = ['pushed', 'stars', 'forks', 'name', 'created'];

/** Repo filters live in the URL (?q=&lang=&sort=&forks=1&archived=0) so a filtered view can be shared. */
export function useRepoFilter(): [RepoFilter, (patch: Partial<RepoFilter>) => void, () => void] {
  const [params, setParams] = useSearchParams();
  const sort = params.get('sort') as RepoSort | null;
  const filter: RepoFilter = {
    query: params.get('q') ?? '',
    language: params.get('lang') ?? '',
    sort: sort && SORTS.includes(sort) ? sort : DEFAULT_FILTER.sort,
    includeForks: params.get('forks') === '1',
    includeArchived: params.get('archived') !== '0',
  };

  const update = (patch: Partial<RepoFilter>) => {
    const f = { ...filter, ...patch };
    const next = new URLSearchParams();
    if (f.query) next.set('q', f.query);
    if (f.language) next.set('lang', f.language);
    if (f.sort !== DEFAULT_FILTER.sort) next.set('sort', f.sort);
    if (f.includeForks) next.set('forks', '1');
    if (!f.includeArchived) next.set('archived', '0');
    setParams(next, { replace: true });
  };
  return [filter, update, () => setParams(new URLSearchParams(), { replace: true })];
}
