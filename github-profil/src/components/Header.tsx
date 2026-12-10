import { Link, useLocation } from 'react-router';
import { useTheme } from '../hooks/useTheme';
import { MoonIcon, SunIcon } from './Icons';
import { RateLimitBadge } from './RateLimitBadge';
import { SearchForm } from './SearchForm';

export function Header({ login }: { login?: string }) {
  const { theme, toggle } = useTheme();
  const { pathname } = useLocation();
  const home = pathname === '/';
  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/85 backdrop-blur dark:border-slate-800 dark:bg-slate-950/85">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5">
        <Link to="/" className="flex shrink-0 items-center gap-2 rounded font-bold focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none">
          <span aria-hidden className="grid size-8 place-items-center rounded-lg bg-indigo-600 text-sm text-white">gh</span>
          <span className="hidden sm:inline">Profile Viewer</span>
        </Link>
        <div className="flex-1">{!home && <div className="max-w-md"><SearchForm initial={login} shortcut /></div>}</div>
        <RateLimitBadge />
        <button type="button" onClick={toggle} className="btn px-2" aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
          {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
        </button>
      </div>
    </header>
  );
}
