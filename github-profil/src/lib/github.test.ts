import { describe, expect, it, vi } from 'vitest';
import { json, repo, user } from '../test/fixtures';
import { fetchRepos, fetchUser, GitHubError, lastPageFromLink, onRateLimit, readRateLimit } from './github';

describe('readRateLimit', () => {
  it('reads the X-RateLimit headers', () => {
    const h = new Headers({ 'x-ratelimit-limit': '60', 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1700000000' });
    expect(readRateLimit(h)).toEqual({ limit: 60, remaining: 0, resetAt: 1_700_000_000_000 });
  });
  it('returns null without them', () => {
    expect(readRateLimit(new Headers())).toBeNull();
  });
});

describe('lastPageFromLink', () => {
  it('finds rel="last"', () => {
    const link =
      '<https://api.github.com/user/1/repos?per_page=100&page=2>; rel="next", <https://api.github.com/user/1/repos?per_page=100&page=7>; rel="last"';
    expect(lastPageFromLink(link)).toBe(7);
  });
  it('is null on the last page or without a header', () => {
    expect(lastPageFromLink('<https://api.github.com/x?page=1>; rel="prev"')).toBeNull();
    expect(lastPageFromLink(null)).toBeNull();
  });
});

describe('fetchUser', () => {
  it('returns the user and reports the rate limit', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(user)));
    const seen = vi.fn();
    const off = onRateLimit(seen);
    await expect(fetchUser('ada-dev')).resolves.toMatchObject({ login: 'ada-dev' });
    expect(seen).toHaveBeenLastCalledWith(expect.objectContaining({ remaining: 57, limit: 60 }));
    off();
  });

  it('maps 404 to not_found', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ message: 'Not Found' }, 404)));
    await expect(fetchUser('nobody')).rejects.toMatchObject({ kind: 'not_found', status: 404 });
  });

  it('maps an exhausted quota to rate_limited with the reset time', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ message: 'API rate limit exceeded' }, 403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1700000000' })));
    const err = await fetchUser('ada-dev').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(GitHubError);
    expect(err).toMatchObject({ kind: 'rate_limited', rateLimit: { resetAt: 1_700_000_000_000 } });
  });

  it('maps a 403 with quota left to a plain http error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({}, 403)));
    await expect(fetchUser('x')).rejects.toMatchObject({ kind: 'http', status: 403 });
  });

  it('maps a failed fetch to network', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(fetchUser('x')).rejects.toMatchObject({ kind: 'network' });
  });

  it('encodes the login in the URL', async () => {
    const f = vi.fn(async () => json(user));
    vi.stubGlobal('fetch', f);
    await fetchUser('a/b');
    expect(f).toHaveBeenCalledWith('https://api.github.com/users/a%2Fb', expect.anything());
  });
});

describe('fetchRepos', () => {
  it('follows the Link header and fetches the remaining pages', async () => {
    const f = vi.fn(async (url: string) => {
      const page = Number(new URL(url).searchParams.get('page'));
      const headers: Record<string, string> = page === 1 ? { link: '<https://api.github.com/users/a/repos?per_page=100&page=3>; rel="last"' } : {};
      return json([repo({ name: `p${page}` })], 200, headers);
    });
    vi.stubGlobal('fetch', f);
    const out = await fetchRepos('a');
    expect(f).toHaveBeenCalledTimes(3);
    expect(out.repos.map((r) => r.name)).toEqual(['p1', 'p2', 'p3']);
    expect(out.truncated).toBe(false);
  });

  it('stops at 5 pages and says the list was cut', async () => {
    const f = vi.fn(async () => json([repo({ name: 'x' })], 200, { link: '<https://api.github.com/users/a/repos?page=9>; rel="last"' }));
    vi.stubGlobal('fetch', f);
    const out = await fetchRepos('a');
    expect(f).toHaveBeenCalledTimes(5);
    expect(out.truncated).toBe(true);
  });
});
