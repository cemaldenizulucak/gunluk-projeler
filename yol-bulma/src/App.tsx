import { useEffect, useState } from 'react';
import { CompareTable } from './components/CompareTable';
import { ControlPanel } from './components/ControlPanel';
import { GridCanvas } from './components/GridCanvas';
import { Legend } from './components/Legend';
import { StatsBar } from './components/StatsBar';
import { useAnimation } from './hooks/useAnimation';
import { shareUrl } from './lib/share';
import { persist, useLab, type Tool } from './lib/store';

const TOOL_KEYS: Record<string, Tool> = { '1': 'wall', '2': 'weight', '3': 'erase' };

export default function App() {
  const theme = useLab((s) => s.theme);
  const loadedFromLink = useLab((s) => s.loadedFromLink);
  const [toast, setToast] = useState<string | null>(null);
  const [fallbackLink, setFallbackLink] = useState<string | null>(null);

  useAnimation();

  // Save settings and board on every change.
  useEffect(() => useLab.subscribe(persist), []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  // Global shortcuts (ignored while typing in a form field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement;
      if (target.closest('select, textarea, input:not([type=radio]):not([type=checkbox])')) return;
      const s = useLab.getState();
      const key = e.key.toLowerCase();
      if (TOOL_KEYS[key]) s.set('tool', TOOL_KEYS[key]);
      else if (key === 'r') s.run();
      else if (key === 'p') (s.status === 'running' ? s.pause : s.resume)();
      else if (key === 'c') s.clearPath();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const share = async () => {
    const link = shareUrl(useLab.getState().grid, location.href);
    try {
      await navigator.clipboard.writeText(link);
      setFallbackLink(null);
      setToast('Link copied: anyone who opens it sees this board.');
    } catch {
      setFallbackLink(link);
    }
  };

  const dismissLink = () => {
    history.replaceState(null, '', location.pathname + location.search);
    useLab.setState({ loadedFromLink: false });
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1400px] flex-col gap-4 p-3 sm:p-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Logo />
          <div>
            <h1 className="text-lg font-bold leading-tight">Pathfinder Lab</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">Watch A*, Dijkstra, BFS and Greedy search a grid you draw.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn" onClick={share}>
            Share board
          </button>
          <button
            className="btn"
            onClick={() => useLab.getState().set('theme', theme === 'dark' ? 'light' : 'dark')}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {theme === 'dark' ? '☀' : '☾'}
          </button>
        </div>
      </header>

      {loadedFromLink && (
        <div className="card flex items-center justify-between gap-3 border-teal-300 bg-teal-50 text-sm dark:border-teal-800 dark:bg-teal-950/40">
          <span>You are looking at a shared board.</span>
          <button className="btn" onClick={dismissLink}>
            Keep as my board
          </button>
        </div>
      )}
      {fallbackLink && (
        <div className="card text-sm">
          <label className="block">
            <span className="label">Copy this link to share the board</span>
            <input className="field font-mono text-xs" readOnly value={fallbackLink} onFocus={(e) => e.currentTarget.select()} />
          </label>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
        <aside className="card order-2 h-fit lg:order-none">
          <ControlPanel />
        </aside>
        <main className="min-w-0 space-y-4">
          <div className="card space-y-3">
            <GridCanvas />
            <Legend />
          </div>
          <StatsBar />
          <CompareTable />
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Keyboard: focus the board, move with the arrow keys, Space draws, S / G place start and goal. Anywhere: R runs, P pauses, C clears the path, 1-3 pick a tool.
          </p>
        </main>
      </div>

      {toast && (
        <div role="status" className="fixed bottom-4 left-1/2 -translate-x-1/2 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white shadow-lg dark:bg-slate-100 dark:text-slate-900">
          {toast}
        </div>
      )}
    </div>
  );
}

function Logo() {
  return (
    <svg viewBox="0 0 40 40" className="size-9 shrink-0" aria-hidden>
      <rect width="40" height="40" rx="10" className="fill-teal-600" />
      <path d="M10 30V20h10V10h10" stroke="#fbbf24" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="10" cy="30" r="4" fill="#34d399" stroke="white" strokeWidth="1.5" />
      <circle cx="30" cy="10" r="4" fill="#fb7185" stroke="white" strokeWidth="1.5" />
    </svg>
  );
}
