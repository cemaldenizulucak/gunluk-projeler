import { useQuery } from '@tanstack/react-query';
import { fetchRepos, fetchUser, GitHubError } from '../lib/github';

// Do not retry answers that will not change (404, rate limit); retry network blips once.
const retry = (count: number, err: Error) => !(err instanceof GitHubError && err.kind !== 'network') && count < 1;

export function useUser(login: string) {
  return useQuery({
    queryKey: ['user', login.toLowerCase()],
    queryFn: ({ signal }) => fetchUser(login, signal),
    retry,
  });
}

export function useRepos(login: string, enabled: boolean) {
  return useQuery({
    queryKey: ['repos', login.toLowerCase()],
    queryFn: ({ signal }) => fetchRepos(login, signal),
    enabled,
    retry,
  });
}
