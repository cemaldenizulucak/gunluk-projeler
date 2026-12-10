import type { GitHubRepo } from './types';

export type LanguageMetric = 'repos' | 'stars';
export interface LanguageSlice {
  language: string;
  value: number;
  share: number;
}

/**
 * Groups repos by primary language. Repos without a language are left out;
 * anything beyond `maxSlices - 1` languages is folded into "Other".
 */
export function languageBreakdown(repos: GitHubRepo[], metric: LanguageMetric = 'repos', maxSlices = 7): LanguageSlice[] {
  const totals = new Map<string, number>();
  for (const r of repos) {
    if (!r.language) continue;
    const add = metric === 'repos' ? 1 : r.stargazers_count;
    totals.set(r.language, (totals.get(r.language) ?? 0) + add);
  }
  const sorted = [...totals.entries()]
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const sum = sorted.reduce((s, [, v]) => s + v, 0);
  if (sum === 0) return [];
  let rows = sorted;
  if (sorted.length > maxSlices) {
    const head = sorted.slice(0, maxSlices - 1);
    const rest = sorted.slice(maxSlices - 1).reduce((s, [, v]) => s + v, 0);
    rows = [...head, ['Other', rest]];
  }
  return rows.map(([language, value]) => ({ language, value, share: value / sum }));
}

export function topStarred(repos: GitHubRepo[], n = 5): GitHubRepo[] {
  return repos
    .filter((r) => !r.fork && r.stargazers_count > 0)
    .sort((a, b) => b.stargazers_count - a.stargazers_count || b.forks_count - a.forks_count)
    .slice(0, n);
}

/** Number of repos created per year, with empty years filled in. */
export function reposByYear(repos: GitHubRepo[]): { year: number; count: number }[] {
  if (repos.length === 0) return [];
  const counts = new Map<number, number>();
  for (const r of repos) {
    const y = new Date(r.created_at).getUTCFullYear();
    counts.set(y, (counts.get(y) ?? 0) + 1);
  }
  const years = [...counts.keys()];
  const min = Math.min(...years);
  const max = Math.max(...years);
  const out: { year: number; count: number }[] = [];
  for (let y = min; y <= max; y++) out.push({ year: y, count: counts.get(y) ?? 0 });
  return out;
}

export interface Totals {
  stars: number;
  forks: number;
  original: number;
  forked: number;
  languages: number;
}

export function totals(repos: GitHubRepo[]): Totals {
  const langs = new Set<string>();
  let stars = 0;
  let forks = 0;
  let forked = 0;
  for (const r of repos) {
    if (r.fork) {
      forked++;
      continue;
    }
    stars += r.stargazers_count;
    forks += r.forks_count;
    if (r.language) langs.add(r.language);
  }
  return { stars, forks, original: repos.length - forked, forked, languages: langs.size };
}

export type RepoSort = 'pushed' | 'stars' | 'forks' | 'name' | 'created';
export interface RepoFilter {
  query: string;
  language: string; // '' = all
  sort: RepoSort;
  includeForks: boolean;
  includeArchived: boolean;
}

export const DEFAULT_FILTER: RepoFilter = {
  query: '',
  language: '',
  sort: 'pushed',
  includeForks: false,
  includeArchived: true,
};

const time = (s: string | null) => (s ? Date.parse(s) : 0);

export function filterRepos(repos: GitHubRepo[], f: RepoFilter): GitHubRepo[] {
  const q = f.query.trim().toLowerCase();
  const list = repos.filter((r) => {
    if (!f.includeForks && r.fork) return false;
    if (!f.includeArchived && r.archived) return false;
    if (f.language && (r.language ?? '') !== f.language) return false;
    if (!q) return true;
    return (
      r.name.toLowerCase().includes(q) ||
      (r.description ?? '').toLowerCase().includes(q) ||
      (r.topics ?? []).some((t) => t.toLowerCase().includes(q))
    );
  });
  const cmp: Record<RepoSort, (a: GitHubRepo, b: GitHubRepo) => number> = {
    pushed: (a, b) => time(b.pushed_at) - time(a.pushed_at),
    created: (a, b) => time(b.created_at) - time(a.created_at),
    stars: (a, b) => b.stargazers_count - a.stargazers_count,
    forks: (a, b) => b.forks_count - a.forks_count,
    name: (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  };
  return list.sort((a, b) => cmp[f.sort](a, b) || a.name.localeCompare(b.name));
}

/** Languages present in the list, most common first (for the filter dropdown). */
export function languageOptions(repos: GitHubRepo[]): string[] {
  const counts = new Map<string, number>();
  for (const r of repos) if (r.language) counts.set(r.language, (counts.get(r.language) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([l]) => l);
}
