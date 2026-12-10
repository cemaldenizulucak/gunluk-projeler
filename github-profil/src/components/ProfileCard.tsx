import { compact, monthYear, toUrl } from '../lib/format';
import type { GitHubUser } from '../lib/types';
import { BuildingIcon, CalendarIcon, LinkIcon, PinIcon } from './Icons';

export function ProfileCard({ user }: { user: GitHubUser }) {
  const blog = user.blog ? toUrl(user.blog) : null;
  return (
    <section aria-labelledby="profile-name" className="card lg:sticky lg:top-20">
      <img
        src={user.avatar_url}
        alt={`Avatar of ${user.login}`}
        width={160}
        height={160}
        className="mx-auto size-32 rounded-full border border-slate-200 object-cover sm:size-40 dark:border-slate-700"
      />
      <div className="mt-4 text-center lg:text-left">
        <h1 id="profile-name" className="text-xl font-bold">
          {user.name ?? user.login}
        </h1>
        <a href={user.html_url} target="_blank" rel="noreferrer" className="text-slate-500 hover:text-indigo-600 hover:underline dark:text-slate-400">
          @{user.login}
        </a>
        {user.type === 'Organization' && <span className="tag ml-2 align-middle">Organization</span>}
      </div>
      {user.bio && <p className="mt-3 text-sm whitespace-pre-line text-slate-700 dark:text-slate-300">{user.bio}</p>}

      <p className="mt-4 flex justify-center gap-4 text-sm lg:justify-start">
        <span>
          <strong className="tabular">{compact(user.followers)}</strong> <span className="text-slate-500">followers</span>
        </span>
        <span>
          <strong className="tabular">{compact(user.following)}</strong> <span className="text-slate-500">following</span>
        </span>
      </p>

      <ul className="mt-4 space-y-1.5 text-sm text-slate-600 dark:text-slate-400">
        {user.company && (
          <li className="flex items-center gap-2"><BuildingIcon className="shrink-0" /> {user.company}</li>
        )}
        {user.location && (
          <li className="flex items-center gap-2"><PinIcon className="shrink-0" /> {user.location}</li>
        )}
        {blog && (
          <li className="flex items-center gap-2 break-all">
            <LinkIcon className="shrink-0" />
            <a href={blog} target="_blank" rel="noreferrer nofollow" className="hover:text-indigo-600 hover:underline">
              {blog.replace(/^https?:\/\//, '').replace(/\/$/, '')}
            </a>
          </li>
        )}
        <li className="flex items-center gap-2"><CalendarIcon className="shrink-0" /> Joined {monthYear(user.created_at)}</li>
      </ul>
      <a href={user.html_url} target="_blank" rel="noreferrer" className="btn mt-5 w-full">
        Open on GitHub
      </a>
    </section>
  );
}
