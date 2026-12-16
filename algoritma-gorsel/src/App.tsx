import { useEffect, useMemo, useState } from 'react';
import { LinkIcon, MoonIcon, SunIcon } from './components/Icons';
import { RaceView } from './components/RaceView';
import { SettingsPanel } from './components/SettingsPanel';
import { SingleView } from './components/SingleView';
import { useTheme } from './hooks';
import { getAlgorithm } from './lib/algorithms';
import { makeInput, randomSeed } from './lib/input';
import { loadSettings, saveSettings, toHash, type Mode, type Settings } from './lib/settings';

export default function App() {
  const { theme, toggle } = useTheme();
  const [settings, setSettings] = useState<Settings>(() => loadSettings(location.hash));
  const [toast, setToast] = useState<string | null>(null);
  const update = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }));
  const shuffle = () => update({ seed: randomSeed(), custom: null });

  // Settings live in the URL (shareable) and in localStorage (remembered on the next visit).
  useEffect(() => {
    saveSettings(settings);
    history.replaceState(null, '', toHash(settings));
  }, [settings]);

  useEffect(() => {
    const onHash = () => setSettings(loadSettings(location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'n' || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement | null)?.closest('input, textarea, select')) return;
      setSettings((s) => ({ ...s, seed: randomSeed(), custom: null }));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const input = useMemo(
    () => settings.custom ?? makeInput(settings.pattern, settings.size, settings.seed),
    [settings.custom, settings.pattern, settings.size, settings.seed],
  );
  const raceKey = settings.race.join(',');
  const raceIds = useMemo(() => settings.race, [raceKey]); // stable identity while the selection is unchanged

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      setToast('Link copied: anyone opening it sees this exact array.');
    } catch {
      setToast('Could not copy. Copy the address bar instead.');
    }
  };

  const tabs: { id: Mode; label: string }[] = [
    { id: 'single', label: 'Step through' },
    { id: 'race', label: 'Race' },
  ];
  const inputKey = input.join(',');

  return (
    <div className="mx-auto flex min-h-screen max-w-7xl flex-col gap-4 px-3 py-4 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="grid size-9 place-items-center rounded-lg bg-indigo-600 text-white" aria-hidden>
            <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
              <rect x="2" y="12" width="3" height="6" rx="1" />
              <rect x="6.5" y="9" width="3" height="9" rx="1" />
              <rect x="11" y="5" width="3" height="13" rx="1" />
              <rect x="15.5" y="2" width="3" height="16" rx="1" />
            </svg>
          </div>
          <div>
            <h1 className="text-lg leading-tight font-bold">SortLab</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">See how sorting algorithms really work</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div role="tablist" aria-label="Mode" className="flex rounded-lg bg-slate-200 p-1 dark:bg-slate-900">
            {tabs.map((t) => (
              <button key={t.id} type="button" role="tab" className="tab" aria-selected={settings.mode === t.id} onClick={() => update({ mode: t.id })}>
                {t.label}
              </button>
            ))}
          </div>
          <button type="button" className="icon-btn" onClick={copyLink} aria-label="Copy shareable link" title="Copy shareable link">
            <LinkIcon />
          </button>
          <button type="button" className="icon-btn" onClick={toggle} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
        </div>
      </header>

      <SettingsPanel key={settings.custom ? 'custom' : 'gen'} settings={settings} input={input} onChange={update} onShuffle={shuffle} />

      <main>
        {settings.mode === 'single' ? (
          <SingleView key={`${settings.algo}|${inputKey}`} algo={getAlgorithm(settings.algo)} input={input} speed={settings.speed} />
        ) : (
          <RaceView key={`${raceKey}|${inputKey}`} ids={raceIds} input={input} speed={settings.speed} />
        )}
      </main>

      <footer className="mt-auto pt-2 text-center text-xs text-slate-500 dark:text-slate-400">
        Keys: <kbd>Space</kbd> play/pause · <kbd>←</kbd>/<kbd>→</kbd> step (Shift ×10) · <kbd>Home</kbd>/<kbd>End</kbd> · <kbd>N</kbd> new array
      </footer>

      <div className="pointer-events-none fixed inset-x-0 bottom-4 flex justify-center" aria-live="polite">
        {toast && <div className="pointer-events-auto rounded-lg bg-slate-900 px-3 py-2 text-sm text-white shadow-lg dark:bg-slate-100 dark:text-slate-900">{toast}</div>}
      </div>
    </div>
  );
}
