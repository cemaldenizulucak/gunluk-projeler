import type { GitHubRepo, GitHubUser, RateLimit } from './types';

export const API = 'https://api.github.com';
/** Fetch at most this many pages of 100 repos (GitHub caps unauthenticated quota at 60 requests/hour). */
export const MAX_REPO_PAGES = 5;

export type GitHubErrorKind = 'not_found' | 'rate_limited' | 'network' | 'http';

export class GitHubError extends Error {
  readonly kind: GitHubErrorKind;
  readonly status?: number;
  readonly rateLimit?: RateLimit;

  constructor(kind: GitHubErrorKind, message: string, opts: { status?: number; rateLimit?: RateLimit } = {}) {
    super(message);
    this.name = 'GitHubError';
    this.kind = kind;
    this.status = opts.status;
    this.rateLimit = opts.rateLimit;
  }
}

/** Reads the X-RateLimit-* headers. Returns null when they are missing. */
export function readRateLimit(headers: Headers): RateLimit | null {
  const limit = Number(headers.get('x-ratelimit-limit'));
  const remaining = Number(headers.get('x-ratelimit-remaining'));
  const reset = Number(headers.get('x-ratelimit-reset'));
  if (!headers.has('x-ratelimit-remaining') || [limit, remaining, reset].some(Number.isNaN)) return null;
  return { limit, remaining, resetAt: reset * 1000 };
}

/** Parses a Link header and returns the page number of rel="last", if any. */
export function lastPageFromLink(link: string | null): number | null {
  if (!link) return null;
  for (const part of link.split(',')) {
    const m = part.match(/<([^>]+)>;\s*rel="last"/);
    if (m?.[1]) {
      const page = new URL(m[1]).searchParams.get('page');
      return page ? Number(page) : null;
    }
  }
  return null;
}

type Listener = (rl: RateLimit) => void;
const listeners = new Set<Listener>();
let lastRateLimit: RateLimit | null = null;

/** Subscribe to rate-limit updates from every API response. */
export function onRateLimit(fn: Listener): () => void {
  listeners.add(fn);
  if (lastRateLimit) fn(lastRateLimit);
  return () => listeners.delete(fn);
}

async function request(path: string, signal?: AbortSignal): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, { headers: { Accept: 'application/vnd.github+json' }, signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new GitHubError('network', 'Could not reach GitHub. Check your connection and try again.');
  }
  const rateLimit = readRateLimit(res.headers) ?? undefined;
  if (rateLimit) {
    lastRateLimit = rateLimit;
    listeners.forEach((fn) => fn(rateLimit));
  }
  if (res.ok) return res;
  if (res.status === 404) throw new GitHubError('not_found', 'No GitHub user with that name.', { status: 404 });
  if ((res.status === 403 || res.status === 429) && rateLimit?.remaining === 0) {
    throw new GitHubError('rate_limited', 'GitHub API rate limit reached.', { status: res.status, rateLimit });
  }
  throw new GitHubError('http', `GitHub answered with HTTP ${res.status}.`, { status: res.status, rateLimit });
}

export async function fetchUser(login: string, signal?: AbortSignal): Promise<GitHubUser> {
  const res = await request(`/users/${encodeURIComponent(login)}`, signal);
  return (await res.json()) as GitHubUser;
}

/**
 * Fetches all public repos (up to MAX_REPO_PAGES × 100). Reads the Link header
 * after the first page so the remaining pages are requested in parallel.
 */
export async function fetchRepos(login: string, signal?: AbortSignal): Promise<{ repos: GitHubRepo[]; truncated: boolean }> {
  const path = (page: number) => `/users/${encodeURIComponent(login)}/repos?per_page=100&sort=pushed&page=${page}`;
  const first = await request(path(1), signal);
  const repos = (await first.json()) as GitHubRepo[];
  const last = lastPageFromLink(first.headers.get('link')) ?? 1;
  const upTo = Math.min(last, MAX_REPO_PAGES);
  if (upTo > 1) {
    const pages = await Promise.all(
      Array.from({ length: upTo - 1 }, (_, i) => request(path(i + 2), signal).then((r) => r.json() as Promise<GitHubRepo[]>)),
    );
    for (const p of pages) repos.push(...p);
  }
  return { repos, truncated: last > MAX_REPO_PAGES };
}
