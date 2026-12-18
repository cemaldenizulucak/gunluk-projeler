import { useEffect, useMemo, useReducer, useState } from 'react';
import { ContrastGrid } from './components/ContrastGrid';
import { DetailPanel } from './components/DetailPanel';
import { ExportPanel } from './components/ExportPanel';
import { MoonIcon, PlusIcon, RedoIcon, ShareIcon, SunIcon, UndoIcon } from './components/Icons';
import { SavedPanel } from './components/SavedPanel';
import { Swatch } from './components/Swatch';
import { copyText, useShortcuts, useTheme, useToast } from './hooks';
import { simulate, VISION_LABELS, VISIONS, type Vision } from './lib/cvd';
import { generatePalette, HARMONIES, HARMONY_LABELS, type Harmony, type Slot } from './lib/generate';
import { createState, MAX_COLORS, MIN_COLORS, paletteReducer } from './lib/palette';
import { fromHash, load, save, toHash, type SavedPalette } from './lib/storage';

interface Props {
  /** Injected in tests for reproducible palettes. */
  random?: () => number;
}

function initial() {
  const { data, corrupt } = load();
  const shared = fromHash(window.location.hash);
  const slots: Slot[] = shared ? shared.map((hex) => ({ hex, locked: false })) : data.slots;
  return { data: { ...data, slots }, corrupt, fromLink: Boolean(shared) };
}

export default function App({ random = Math.random }: Props) {
  const [boot] = useState(initial);
  const [state, dispatch] = useReducer(paletteReducer, boot.data.slots, createState);
  const [harmony, setHarmony] = useState<Harmony>(boot.data.harmony);
  const [saved, setSaved] = useState<SavedPalette[]>(boot.data.saved);
  const [vision, setVision] = useState<Vision>('normal');
  const [selected, setSelected] = useState(0);
  const { theme, toggle: toggleTheme } = useTheme();
  const toast = useToast();
  const { slots } = state;
  const hexes = useMemo(() => slots.map((s) => s.hex), [slots]);
  const sel = Math.min(selected, slots.length - 1);

  useEffect(() => {
    if (boot.corrupt) toast.show('Saved data was damaged, so a fresh palette was loaded.');
    else if (boot.fromLink) toast.show('Palette loaded from the shared link.');
  }, [boot, toast.show]); // eslint-disable-line react-hooks/exhaustive-deps

  // Persist everything; tell the user once if the browser refuses (private mode / full quota).
  const [storageWarned, setStorageWarned] = useState(false);
  useEffect(() => {
    const ok = save({ slots, harmony, saved });
    if (!ok && !storageWarned) {
      setStorageWarned(true);
      toast.show('This browser is not letting the app save. Changes will be lost on reload.');
    }
  }, [slots, harmony, saved]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the URL shareable without adding a browser history entry per click.
  useEffect(() => {
    const hash = toHash(hexes);
    if (window.location.hash !== hash) history.replaceState(null, '', hash);
  }, [hexes]);

  useEffect(() => {
    const onHash = () => {
      const shared = fromHash(window.location.hash);
      if (shared && shared.join() !== hexes.join()) dispatch({ type: 'replace', slots: shared.map((hex) => ({ hex, locked: false })) });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [hexes]);

  const generate = () => {
    if (slots.every((s) => s.locked)) {
      toast.show('All colours are locked. Unlock one to generate.');
      return;
    }
    dispatch({ type: 'replace', slots: generatePalette(slots, harmony, random) });
  };
  const toggleLock = (i: number) => {
    if (!slots[i]) return;
    dispatch({ type: 'toggleLock', index: i });
    toast.show(`Colour ${i + 1} ${slots[i].locked ? 'unlocked' : 'locked'}`);
  };
  const undo = () => {
    if (state.past.length) dispatch({ type: 'undo' });
  };
  const redo = () => {
    if (state.future.length) dispatch({ type: 'redo' });
  };
  useShortcuts({ generate, undo, redo, toggleLock });

  const addColor = () => {
    // Treat every current colour as locked so the new one harmonises with all of them.
    const next = generatePalette([...slots.map((s) => ({ ...s, locked: true })), { hex: '#808080', locked: false }], harmony, random);
    dispatch({ type: 'add', hex: next.at(-1)!.hex });
    setSelected(slots.length);
  };
  const copy = async (text: string, label = text) => {
    toast.show((await copyText(text)) ? `Copied ${label}` : `Copy was blocked by the browser: ${text}`);
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
        <h1 className="flex items-center gap-2 text-lg font-bold">
          <span aria-hidden="true" className="flex h-5 w-8 overflow-hidden rounded">
            {hexes.slice(0, 4).map((h, i) => (
              <span key={i} className="flex-1" style={{ backgroundColor: h }} />
            ))}
          </span>
          PaletteLab
        </h1>
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-sm">
            <span className="text-slate-500 dark:text-slate-400">Harmony</span>
            <select className="field w-auto py-1" value={harmony} onChange={(e) => setHarmony(e.target.value as Harmony)}>
              {HARMONIES.map((h) => (
                <option key={h} value={h}>{HARMONY_LABELS[h]}</option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-sm">
            <span className="text-slate-500 dark:text-slate-400">Preview as</span>
            <select className="field w-auto py-1" value={vision} onChange={(e) => setVision(e.target.value as Vision)}>
              {VISIONS.map((v) => (
                <option key={v} value={v}>{VISION_LABELS[v]}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" className="icon-btn" onClick={undo} disabled={!state.past.length} aria-label="Undo" title="Undo (Ctrl+Z)">
            <UndoIcon />
          </button>
          <button type="button" className="icon-btn" onClick={redo} disabled={!state.future.length} aria-label="Redo" title="Redo (Ctrl+Shift+Z)">
            <RedoIcon />
          </button>
          <button type="button" className="icon-btn" onClick={() => copy(window.location.href, 'share link')} aria-label="Copy share link" title="Copy share link">
            <ShareIcon />
          </button>
          <button type="button" className="icon-btn" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
          <button type="button" className="btn ml-1" onClick={addColor} disabled={slots.length >= MAX_COLORS} title={`Up to ${MAX_COLORS} colours`}>
            <PlusIcon /> Add colour
          </button>
          <button type="button" className="btn btn-primary" onClick={generate}>
            Generate <span className="hidden rounded bg-white/20 px-1 font-mono text-xs sm:inline">Space</span>
          </button>
        </div>
      </header>

      <main className="flex flex-1 flex-col">
        <div>
          <ul className="flex flex-col sm:h-[min(58vh,560px)] sm:min-h-80 sm:flex-row" aria-label="Palette">
            {slots.map((s, i) => (
              <Swatch
                key={i}
                index={i}
                count={slots.length}
                hex={s.hex}
                display={simulate(s.hex, vision)}
                locked={s.locked}
                selected={i === sel}
                canRemove={slots.length > MIN_COLORS}
                onSelect={() => setSelected(i)}
                onHex={(hex) => dispatch({ type: 'setHex', index: i, hex })}
                onLock={() => toggleLock(i)}
                onCopy={() => copy(s.hex)}
                onMove={(to) => {
                  dispatch({ type: 'move', index: i, to });
                  setSelected(to);
                }}
                onRemove={() => dispatch({ type: 'remove', index: i })}
              />
            ))}
          </ul>
        </div>
        {vision !== 'normal' && (
          <p className="bg-amber-100 px-4 py-1.5 text-center text-sm text-amber-900 dark:bg-amber-900/40 dark:text-amber-100">
            Showing a simulation of {VISION_LABELS[vision].toLowerCase()}. Hex values and exports are unchanged.
          </p>
        )}

        <div className="mx-auto grid w-full max-w-7xl gap-4 p-4 lg:grid-cols-3">
          <div className="min-w-0 lg:col-span-2">
            <ContrastGrid colors={hexes} />
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            {slots[sel] && (
              <DetailPanel
                index={sel}
                hex={slots[sel].hex}
                onPick={(hex) => dispatch({ type: 'setHex', index: sel, hex })}
                onCopy={(v) => copy(v)}
              />
            )}
            <ExportPanel colors={hexes} notify={toast.show} />
            <SavedPanel
              saved={saved}
              onSave={(name) => {
                setSaved((s) => [{ id: crypto.randomUUID(), name, colors: hexes, createdAt: new Date().toISOString() }, ...s]);
                toast.show(`Saved "${name}"`);
              }}
              onLoad={(p) => {
                dispatch({ type: 'replace', slots: p.colors.map((hex) => ({ hex, locked: false })) });
                toast.show(`Loaded "${p.name}"`);
              }}
              onDelete={(id) => setSaved((s) => s.filter((p) => p.id !== id))}
            />
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 px-4 py-3 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <kbd>Space</kbd> generate · <kbd>1</kbd>–<kbd>8</kbd> lock a colour · <kbd>Ctrl</kbd>+<kbd>Z</kbd> undo ·{' '}
        <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> redo · click a hex to edit it
      </footer>

      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-none fixed bottom-4 left-1/2 -translate-x-1/2 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white shadow-lg transition-opacity dark:bg-white dark:text-slate-900 ${toast.message ? 'opacity-100' : 'opacity-0'}`}
      >
        {toast.message}
      </div>
    </div>
  );
}
