import { compact, relativeTime } from '../lib/format';
import { languageColor } from '../lib/languages';
import type { GitHubRepo } from '../lib/types';
import { ForkIcon, StarIcon } from './Icons';

export function RepoCard({ repo, now }: { repo: GitHubRepo; now?: number }) {
  return (
    <article className="card flex h-full flex-col">
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 font-semibold break-words">
          <a href={repo.html_url} target="_blank" rel="noreferrer" className="text-indigo-700 hover:underline dark:text-indigo-300">
            {repo.name}
          </a>
        </h3>
        <div className="flex shrink-0 gap-1">
          {repo.fork && <span className="pill">Fork</span>}
          {repo.archived && <span className="pill bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200">Archived</span>}
        </div>
      </div>
      <p className="mt-1 flex-1 text-sm text-slate-600 dark:text-slate-400">{repo.description ?? <em className="text-slate-400">No description</em>}</p>
      {repo.topics && repo.topics.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1" aria-label="Topics">
          {repo.topics.slice(0, 4).map((t) => (
            <li key={t} className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">{t}</li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
        {repo.language && (
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ background: languageColor(repo.language) }} />
            {repo.language}
          </span>
        )}
        <span className="flex items-center gap-1" title={`${repo.stargazers_count} stars`}>
          <StarIcon className="size-3.5" /> <span className="tabular">{compact(repo.stargazers_count)}</span>
          <span className="sr-only">stars</span>
        </span>
        <span className="flex items-center gap-1" title={`${repo.forks_count} forks`}>
          <ForkIcon className="size-3.5" /> <span className="tabular">{compact(repo.forks_count)}</span>
          <span className="sr-only">forks</span>
        </span>
        {repo.pushed_at && <span>Updated {relativeTime(repo.pushed_at, now)}</span>}
      </div>
    </article>
  );
}
