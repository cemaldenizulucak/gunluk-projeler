import { useState } from 'react';
import { SAMPLES } from '../data/samples';
import { useApp } from '../state/context';
import type { Page } from '../state/store';
import { Icon, Logo } from './Icon';

const PAGES: [Page, string][] = [['texts', 'Texts'], ['compare', 'Compare'], ['result', 'Result']];

export function Header({ onHelp }: { onHelp: () => void }) {
  const page = useApp((s) => s.page);
  const setPage = useApp((s) => s.setPage);
  const setDocs = useApp((s) => s.setDocs);
  const say = useApp((s) => s.say);
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));

  const toggleTheme = () => {
    document.documentElement.classList.toggle('dark', !dark);
    try { localStorage.setItem('counterpart:theme', dark ? 'light' : 'dark'); } catch { /* storage is blocked */ }
    setDark(!dark);
  };

  return (
    <header className="flex flex-wrap items-center gap-x-2 gap-y-2 border-b border-line bg-bar px-3 py-2.5 sm:gap-x-4 sm:px-4">
      <h1 className="flex items-center gap-2.5 text-lg font-bold tracking-tight"><Logo />Counterpart</h1>
      <nav className="segments order-last w-full sm:order-none sm:w-auto" aria-label="Pages">
        {PAGES.map(([id, label]) => (
          <button key={id} type="button" className="flex-1 sm:flex-none" aria-pressed={page === id} onClick={() => setPage(id)}>{label}</button>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-1">
        <select
          className="h-9 w-26 rounded-md border border-edge bg-page px-2 text-sm font-medium"
          aria-label="Open a sample"
          value=""
          onChange={(event) => {
            const sample = SAMPLES.find((s) => s.id === event.target.value);
            if (!sample) return;
            setDocs(...sample.make());
            say(null);
            setPage('compare');
            // A focused list would swallow the keyboard shortcuts.
            event.target.blur();
          }}
        >
          <option value="" disabled>Samples</option>
          {SAMPLES.map((s) => <option key={s.id} value={s.id}>{s.title}: {s.about}</option>)}
        </select>
        <button type="button" className="btn btn-quiet px-2" onClick={onHelp}>Help</button>
        <button type="button" className="btn btn-quiet btn-icon" onClick={toggleTheme} aria-label={dark ? 'Use light theme' : 'Use dark theme'}>
          <Icon name={dark ? 'sun' : 'moon'} />
        </button>
      </div>
    </header>
  );
}
