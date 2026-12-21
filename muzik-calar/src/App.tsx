import { useCallback, useEffect, useMemo, useState, type DragEvent } from 'react';
import { getEngine } from './audio/engine';
import { Errors, HelpDialog } from './components/Dialogs';
import { KeyboardIcon, LogoIcon, MoonIcon, SunIcon } from './components/Icons';
import { DropZone, Playlist } from './components/Playlist';
import { SettingsPanel } from './components/SettingsPanel';
import { Transport } from './components/Transport';
import { toggleFullscreen, Visualizer } from './components/Visualizer';
import { useShortcuts, useTheme, type ShortcutMap } from './hooks';
import { usePlayer } from './store/player';
import { useSettings } from './store/settings';

const REPEAT_NEXT = { off: 'all', all: 'one', one: 'off' } as const;

export default function App() {
  const { theme, toggle: toggleTheme } = useTheme();
  const [help, setHelp] = useState(false);
  const hasTracks = usePlayer((s) => s.tracks.length > 0);
  const addFiles = usePlayer((s) => s.addFiles);
  const volume = useSettings((s) => s.volume);
  const muted = useSettings((s) => s.muted);

  useEffect(() => {
    getEngine().setVolume(volume, muted);
  }, [volume, muted]);

  const closeHelp = useCallback(() => setHelp(false), []);

  const shortcuts = useMemo<ShortcutMap>(() => {
    const p = () => usePlayer.getState();
    const s = () => useSettings.getState();
    return {
      Space: () => void p().toggle(),
      ArrowRight: () => p().seekBy(5),
      ArrowLeft: () => p().seekBy(-5),
      ArrowUp: () => s().set({ volume: Math.min(1, s().volume + 0.05), muted: false }),
      ArrowDown: () => s().set({ volume: Math.max(0, s().volume - 0.05) }),
      n: () => void p().next(),
      p: () => void p().prev(),
      m: () => s().set({ muted: !s().muted }),
      r: () => s().set({ repeat: REPEAT_NEXT[s().repeat] }),
      '1': () => s().set({ mode: 'bars' }),
      '2': () => s().set({ mode: 'wave' }),
      '3': () => s().set({ mode: 'radial' }),
      f: () => toggleFullscreen(document.querySelector<HTMLElement>('.viz')),
      d: () => void p().addDemo(),
      '?': () => setHelp(true),
    };
  }, []);
  useShortcuts(shortcuts, !help);

  // Dropping a file anywhere on the page adds it, not just on the drop zone.
  const onDrop = (e: DragEvent) => {
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    void addFiles(e.dataTransfer.files);
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-7xl flex-col gap-4 p-3 sm:p-5" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
      <header className="flex items-center gap-3">
        <div className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-500 text-white shadow-md">
          <LogoIcon />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg leading-tight font-bold">Bandscope</h1>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">Music visualiser · Web Audio API</p>
        </div>
        <button type="button" className="icon-btn" onClick={() => setHelp(true)} aria-label="Keyboard shortcuts (?)" title="Keyboard shortcuts (?)">
          <KeyboardIcon />
        </button>
        <button type="button" className="icon-btn" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
          {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
        </button>
      </header>

      <Errors />

      <main className="grid flex-1 grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-h-[26rem] flex-col gap-4 lg:min-h-0">
          {hasTracks ? (
            <Visualizer />
          ) : (
            <div className="card grid flex-1 place-items-center">
              <DropZone big />
            </div>
          )}
          <Transport />
        </div>
        <aside className="flex min-w-0 flex-col gap-4">
          <Playlist />
          <SettingsPanel />
        </aside>
      </main>

      <footer className="text-center text-xs text-slate-500 dark:text-slate-400">
        Audio never leaves your device. Press <kbd>?</kbd> for shortcuts.
      </footer>

      {help && <HelpDialog onClose={closeHelp} />}
    </div>
  );
}
