import { useState } from 'react';
import { Link } from 'react-router';
import { SearchForm } from '../components/SearchForm';
import { XIcon } from '../components/Icons';
import { clearRecent, loadRecent, removeRecent } from '../lib/recent';

const EXAMPLES = ['torvalds', 'gaearon', 'sindresorhus', 'vercel'];

export function HomePage() {
  const [recent, setRecent] = useState(loadRecent);
  return (
    <div className="mx-auto max-w-2xl px-4 pt-16 pb-10 text-center sm:pt-24">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Explore any GitHub profile</h1>
      <p className="mt-3 text-slate-600 dark:text-slate-400">
        Repositories, language breakdown, most-starred projects and activity by year, from the public GitHub API.
      </p>
      <div className="mt-8 text-left">
        <SearchForm size="lg" shortcut />
      </div>

      {recent.length > 0 && (
        <div className="mt-8">
          <div className="flex items-center justify-center gap-3">
            <h2 className="label mb-0">Recent searches</h2>
            <button type="button" className="text-xs text-slate-500 underline hover:text-slate-700" onClick={() => { clearRecent(); setRecent([]); }}>
              Clear
            </button>
          </div>
          <ul className="mt-2 flex flex-wrap justify-center gap-2">
            {recent.map((login) => (
              <li key={login} className="flex items-center rounded-full border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900">
                <Link to={`/u/${login}`} className="rounded-l-full py-1 pr-1 pl-3 text-sm hover:text-indigo-600">
                  @{login}
                </Link>
                <button type="button" aria-label={`Remove ${login} from recent searches`} className="rounded-full p-1.5 text-slate-400 hover:text-rose-600" onClick={() => setRecent(removeRecent(login))}>
                  <XIcon className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-8">
        <h2 className="label">Try one</h2>
        <ul className="flex flex-wrap justify-center gap-2">
          {EXAMPLES.map((login) => (
            <li key={login}>
              <Link to={`/u/${login}`} className="pill inline-block hover:bg-indigo-100 hover:text-indigo-800 dark:hover:bg-indigo-900 dark:hover:text-indigo-200">
                {login}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-12 text-xs text-slate-500">
        Press <kbd className="rounded border border-slate-300 px-1 dark:border-slate-700">/</kbd> to search from anywhere. No sign-in needed: GitHub allows 60 requests an hour per visitor.
      </p>
    </div>
  );
}
