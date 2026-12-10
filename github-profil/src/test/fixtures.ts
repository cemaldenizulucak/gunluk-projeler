import type { GitHubRepo, GitHubUser } from '../lib/types';

export const user: GitHubUser = {
  login: 'ada-dev',
  name: 'Ada Example',
  avatar_url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
  html_url: 'https://github.com/ada-dev',
  bio: 'Builds small, fast web apps.',
  company: 'Example Labs',
  blog: 'ada.example.com',
  location: 'Istanbul',
  twitter_username: null,
  public_repos: 5,
  public_gists: 0,
  followers: 1520,
  following: 12,
  created_at: '2016-03-04T10:00:00Z',
  type: 'User',
};

let nextId = 1;
export function repo(p: Partial<GitHubRepo> & { name: string }): GitHubRepo {
  return {
    id: nextId++,
    full_name: `ada-dev/${p.name}`,
    html_url: `https://github.com/ada-dev/${p.name}`,
    description: null,
    fork: false,
    archived: false,
    language: null,
    stargazers_count: 0,
    forks_count: 0,
    open_issues_count: 0,
    topics: [],
    homepage: null,
    created_at: '2020-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    pushed_at: '2024-01-01T00:00:00Z',
    ...p,
  };
}

export const repos: GitHubRepo[] = [
  repo({ name: 'kanban', language: 'TypeScript', stargazers_count: 120, forks_count: 10, description: 'Drag and drop board', topics: ['react', 'dnd'], created_at: '2021-05-01T00:00:00Z', pushed_at: '2024-06-01T00:00:00Z' }),
  repo({ name: 'pathfinder', language: 'TypeScript', stargazers_count: 40, forks_count: 3, description: 'Graph search visualizer', created_at: '2023-02-01T00:00:00Z', pushed_at: '2024-08-01T00:00:00Z' }),
  repo({ name: 'scraper', language: 'Python', stargazers_count: 7, forks_count: 1, created_at: '2019-07-01T00:00:00Z', pushed_at: '2022-01-01T00:00:00Z', archived: true }),
  repo({ name: 'dotfiles', language: 'Shell', stargazers_count: 0, created_at: '2019-01-01T00:00:00Z', pushed_at: '2023-01-01T00:00:00Z' }),
  repo({ name: 'react', language: 'JavaScript', stargazers_count: 9000, forks_count: 500, fork: true, created_at: '2023-03-01T00:00:00Z', pushed_at: '2023-03-02T00:00:00Z' }),
];

const RL = { 'x-ratelimit-limit': '60', 'x-ratelimit-remaining': '57', 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 1800) };

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...RL, ...headers } });
}

/** A fetch stub that serves the fixtures for /users/ada-dev and 404 for anyone else. */
export function fakeGitHub(overrides: Record<string, () => Response> = {}) {
  return async (input: RequestInfo | URL): Promise<Response> => {
    const url = new URL(String(input));
    for (const [prefix, make] of Object.entries(overrides)) if (url.pathname.startsWith(prefix)) return make();
    if (url.pathname === '/users/ada-dev') return json(user);
    if (url.pathname === '/users/ada-dev/repos') return json(repos);
    return json({ message: 'Not Found' }, 404);
  };
}
