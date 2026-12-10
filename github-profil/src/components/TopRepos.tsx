import { compact } from '../lib/format';
import { languageColor } from '../lib/languages';
import { topStarred } from '../lib/stats';
import type { GitHubRepo } from '../lib/types';
import { StarIcon } from './Icons';

export function TopRepos({ repos }: { repos: GitHubRepo[] }) {
  const top = topStarred(repos, 5);
  const max = top[0]?.stargazers_count ?? 1;
  return (
    <section aria-labelledby="top-title" className="card">
      <h2 id="top-title" className="font-semibold">Most starred</h2>
      {top.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">No starred original repos yet.</p>
      ) : (
        <ol className="mt-3 space-y-3">
          {top.map((r, i) => (
            <li key={r.id} className="text-sm">
              <div className="flex items-center gap-2">
                <span className="tabular w-4 text-slate-400">{i + 1}</span>
                <a href={r.html_url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-medium hover:text-indigo-600 hover:underline">
                  {r.name}
                </a>
                <span className="flex items-center gap-1 text-slate-500">
                  <StarIcon className="size-3.5" /> <span className="tabular">{compact(r.stargazers_count)}</span>
                </span>
              </div>
              <div className="mt-1 ml-6 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden>
                <div className="h-full rounded-full" style={{ width: `${Math.max(4, (r.stargazers_count / max) * 100)}%`, background: languageColor(r.language) }} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
