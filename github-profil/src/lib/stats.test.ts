import { describe, expect, it } from 'vitest';
import { repo, repos } from '../test/fixtures';
import { DEFAULT_FILTER, filterRepos, languageBreakdown, languageOptions, reposByYear, topStarred, totals } from './stats';

describe('languageBreakdown', () => {
  it('counts repos per language, largest first, with shares', () => {
    const rows = languageBreakdown(repos);
    expect(rows.map((r) => [r.language, r.value])).toEqual([
      ['TypeScript', 2],
      ['JavaScript', 1],
      ['Python', 1],
      ['Shell', 1],
    ]);
    expect(rows.reduce((s, r) => s + r.share, 0)).toBeCloseTo(1);
  });

  it('can weigh by stars and drops languages with zero', () => {
    const rows = languageBreakdown(repos.filter((r) => !r.fork), 'stars');
    expect(rows.map((r) => r.language)).toEqual(['TypeScript', 'Python']);
    expect(rows[0]?.value).toBe(160);
  });

  it('folds the tail into "Other"', () => {
    const many = ['A', 'B', 'C', 'D', 'E'].map((l, i) => repo({ name: l, language: l, stargazers_count: 10 - i }));
    const rows = languageBreakdown(many, 'repos', 3);
    expect(rows.map((r) => r.language)).toEqual(['A', 'B', 'Other']);
    expect(rows[2]?.value).toBe(3);
  });

  it('returns nothing for repos without a language', () => {
    expect(languageBreakdown([repo({ name: 'x' })])).toEqual([]);
  });
});

describe('topStarred', () => {
  it('skips forks and unstarred repos', () => {
    expect(topStarred(repos).map((r) => r.name)).toEqual(['kanban', 'pathfinder', 'scraper']);
  });
  it('respects n', () => {
    expect(topStarred(repos, 1)).toHaveLength(1);
  });
});

describe('reposByYear', () => {
  it('fills empty years between the first and last', () => {
    expect(reposByYear(repos)).toEqual([
      { year: 2019, count: 2 },
      { year: 2020, count: 0 },
      { year: 2021, count: 1 },
      { year: 2022, count: 0 },
      { year: 2023, count: 2 },
    ]);
  });
  it('is empty for no repos', () => {
    expect(reposByYear([])).toEqual([]);
  });
});

describe('totals', () => {
  it('sums stars and forks of original repos only', () => {
    expect(totals(repos)).toEqual({ stars: 167, forks: 14, original: 4, forked: 1, languages: 3 });
  });
});

describe('filterRepos', () => {
  const names = (f = {}) => filterRepos(repos, { ...DEFAULT_FILTER, ...f }).map((r) => r.name);

  it('hides forks by default and sorts by last push', () => {
    expect(names()).toEqual(['pathfinder', 'kanban', 'dotfiles', 'scraper']);
  });
  it('includes forks on request', () => {
    expect(names({ includeForks: true })).toContain('react');
  });
  it('hides archived repos on request', () => {
    expect(names({ includeArchived: false })).not.toContain('scraper');
  });
  it('searches name, description and topics, case-insensitively', () => {
    expect(names({ query: 'GRAPH' })).toEqual(['pathfinder']);
    expect(names({ query: 'dnd' })).toEqual(['kanban']);
  });
  it('filters by language', () => {
    expect(names({ language: 'Python' })).toEqual(['scraper']);
  });
  it.each([
    ['stars', ['kanban', 'pathfinder', 'scraper', 'dotfiles']],
    ['name', ['dotfiles', 'kanban', 'pathfinder', 'scraper']],
    ['created', ['pathfinder', 'kanban', 'scraper', 'dotfiles']],
  ] as const)('sorts by %s', (sort, expected) => {
    expect(names({ sort })).toEqual(expected);
  });
});

describe('languageOptions', () => {
  it('lists languages by how often they appear', () => {
    expect(languageOptions(repos)).toEqual(['TypeScript', 'JavaScript', 'Python', 'Shell']);
  });
});
