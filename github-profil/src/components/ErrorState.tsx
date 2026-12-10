import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { relativeTime } from '../lib/format';
import { GitHubError } from '../lib/github';

export function ErrorState({ error, login, onRetry }: { error: Error; login: string; onRetry: () => void }) {
  const gh = error instanceof GitHubError ? error : null;
  let title = 'Something went wrong';
  let body: ReactNode = error.message;
  let canRetry = true;

  if (gh?.kind === 'not_found') {
    title = 'User not found';
    body = (
      <>
        There is no GitHub account called <strong>@{login}</strong>. Check the spelling and try again.
      </>
    );
    canRetry = false;
  } else if (gh?.kind === 'rate_limited') {
    title = 'Rate limit reached';
    body = (
      <>
        GitHub allows {gh.rateLimit?.limit ?? 60} requests per hour without signing in. The quota resets{' '}
        <strong>{gh.rateLimit ? relativeTime(gh.rateLimit.resetAt) : 'within the hour'}</strong>. Profiles you already opened still work from cache.
      </>
    );
  } else if (gh?.kind === 'network') {
    title = 'You seem to be offline';
  }

  return (
    <div role="alert" className="card mx-auto mt-10 max-w-lg text-center">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{body}</p>
      <div className="mt-4 flex justify-center gap-2">
        {canRetry && (
          <button type="button" className="btn btn-primary" onClick={onRetry}>
            Try again
          </button>
        )}
        <Link to="/" className="btn">
          Back to search
        </Link>
      </div>
    </div>
  );
}
