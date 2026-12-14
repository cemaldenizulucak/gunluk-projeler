import { useCallback, useEffect, useReducer, useRef, useState, type ChangeEvent } from 'react';
import { BoardCanvas } from './components/BoardCanvas';
import { MoonIcon, SunIcon } from './components/Icons';
import { LayersPanel } from './components/LayersPanel';
import { Toolbar } from './components/Toolbar';
import { useTheme } from './hooks';
import { downloadBlob, renderPng, timestamp } from './lib/download';
import {
  clearBoard,
  createHistory,
  historyReducer,
  moveShapes,
  removeShapes,
  replaceBoard,
  updateShapes,
  type Command,
} from './lib/history';
import type { ColorToken, StrokeWidth } from './lib/shapes';
import { loadSaved, parseBoard, save, serialize } from './lib/storage';
import { toolForKey, type Tool } from './lib/tools';

type Notice = { kind: 'info' | 'error'; text: string } | null;

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
    && !(target instanceof HTMLInputElement && (target.type === 'radio' || target.type === 'checkbox'));
}

export default function App() {
  const { theme, toggle } = useTheme();
  const [history, dispatch] = useReducer(historyReducer, undefined, () => createHistory(loadSaved()));
  const { shapes } = history;
  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState<ColorToken>('ink');
  const [width, setWidth] = useState<StrokeWidth>(4);
  const [fill, setFill] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const selected = shapes.find((s) => s.id === selectedId) ?? null;
  const exec = useCallback((cmd: Command) => dispatch({ type: 'execute', cmd }), []);

  // Autosave every change; warn once if the browser refuses.
  const [storageOk, setStorageOk] = useState(true);
  useEffect(() => setStorageOk(save(shapes)), [shapes]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  const chooseTool = (t: Tool) => {
    setTool(t);
    if (t !== 'select') setSelectedId(null);
  };

  const chooseColor = (c: ColorToken) => {
    setColor(c);
    if (selected && selected.color !== c) exec(updateShapes([selected], [{ ...selected, color: c }], 'Recolour'));
  };
  const chooseWidth = (w: StrokeWidth) => {
    setWidth(w);
    if (selected && selected.width !== w) exec(updateShapes([selected], [{ ...selected, width: w }], 'Resize stroke'));
  };
  const chooseFill = (f: boolean) => {
    setFill(f);
    if (selected && (selected.kind === 'rect' || selected.kind === 'ellipse') && selected.fill !== f)
      exec(updateShapes([selected], [{ ...selected, fill: f }], 'Fill'));
  };

  const deleteShape = useCallback(
    (id: string) => {
      exec(removeShapes(shapes, new Set([id]), 'Delete'));
      setSelectedId((cur) => (cur === id ? null : cur));
    },
    [exec, shapes],
  );

  const undo = useCallback(() => {
    dispatch({ type: 'undo' });
    setSelectedId(null);
  }, []);
  const redo = useCallback(() => {
    dispatch({ type: 'redo' });
    setSelectedId(null);
  }, []);

  const clear = () => {
    if (shapes.length === 0) return;
    exec(clearBoard(shapes));
    setSelectedId(null);
    setNotice({ kind: 'info', text: 'Board cleared. Press Ctrl+Z to bring it back.' });
  };

  const exportPng = async () => {
    const blob = await renderPng(shapes, theme);
    if (!blob) return setNotice({ kind: 'error', text: 'Could not create the image in this browser.' });
    downloadBlob(blob, `inkboard_${timestamp()}.png`);
  };

  const saveJson = () => downloadBlob(new Blob([serialize(shapes)], { type: 'application/json' }), `inkboard_${timestamp()}.json`);

  const openJson = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const result = parseBoard(await file.text());
    if (!result.ok) return setNotice({ kind: 'error', text: result.error });
    exec(replaceBoard(shapes, result.shapes));
    setSelectedId(null);
    setNotice({ kind: 'info', text: `Opened ${result.shapes.length} shapes. Ctrl+Z undoes the import.` });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && key === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (mod || e.altKey) return;
      if (selectedId && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault();
        deleteShape(selectedId);
        return;
      }
      if (selectedId && e.key.startsWith('Arrow')) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        exec(moveShapes(new Set([selectedId]), dx, dy));
        return;
      }
      if (e.key === 'Escape') {
        setSelectedId(null);
        return;
      }
      const t = toolForKey(e.key);
      if (t) chooseTool(t);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedId, deleteShape, exec, undo, redo]);

  /** Selecting a shape also loads its style into the toolbar, so the controls show what it looks like. */
  const selectShape = (id: string | null) => {
    setSelectedId(id);
    const s = shapes.find((x) => x.id === id);
    if (!s) return;
    setColor(s.color);
    setWidth(s.width);
    if (s.kind === 'rect' || s.kind === 'ellipse') setFill(s.fill);
  };
  const selectFromList = (id: string | null) => {
    selectShape(id);
    if (id) setTool('select');
  };

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-slate-200 bg-white/80 px-3 py-2 backdrop-blur sm:px-4 dark:border-slate-800 dark:bg-slate-900/80">
        <h1 className="flex items-center gap-2 text-lg font-bold tracking-tight">
          <span className="grid size-7 place-items-center rounded-lg bg-sky-600 text-sm text-white" aria-hidden>
            ✎
          </span>
          Inkboard
        </h1>
        <Toolbar
          tool={tool}
          onTool={chooseTool}
          color={color}
          onColor={chooseColor}
          width={width}
          onWidth={chooseWidth}
          fill={fill}
          onFill={chooseFill}
          theme={theme}
          canUndo={history.past.length > 0}
          canRedo={history.future.length > 0}
          onUndo={undo}
          onRedo={redo}
        />
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
            Open
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={openJson} data-testid="file-input" />
          <button type="button" className="btn" onClick={saveJson} disabled={shapes.length === 0}>
            Save
          </button>
          <button type="button" className="btn btn-primary" onClick={exportPng} disabled={shapes.length === 0}>
            Export PNG
          </button>
          <button type="button" className="btn" onClick={clear} disabled={shapes.length === 0}>
            Clear
          </button>
          <button type="button" className="icon-btn" onClick={toggle} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <main className="relative min-h-[50vh] flex-1 overflow-hidden">
          <BoardCanvas
            shapes={shapes}
            tool={tool}
            color={color}
            width={width}
            fill={fill}
            theme={theme}
            selectedId={selectedId}
            onSelect={selectShape}
            onCommit={exec}
          />
          {shapes.length === 0 && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center p-6 text-center">
              <div className="max-w-sm text-slate-400 dark:text-slate-500">
                <p className="text-lg font-semibold">Your board is empty</p>
                <p className="mt-1 text-sm">
                  Pick a tool and drag to draw. Shortcuts: <kbd>P</kbd> pen, <kbd>R</kbd> rectangle, <kbd>A</kbd> arrow, <kbd>E</kbd> eraser. Hold <kbd>Shift</kbd> for straight lines and perfect circles.
                </p>
              </div>
            </div>
          )}
          <div className="pointer-events-none absolute right-3 bottom-3 left-3 flex flex-col items-end gap-2" aria-live="polite">
            {!storageOk && (
              <p className="toast toast-error" role="alert">
                Autosave is off: this browser is not allowing storage. Use Save to keep your work.
              </p>
            )}
            {notice && (
              <p className={`toast ${notice.kind === 'error' ? 'toast-error' : ''}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
                {notice.text}
              </p>
            )}
          </div>
        </main>

        <aside className="flex max-h-[35vh] flex-col gap-4 border-t border-slate-200 bg-white p-3 md:max-h-none md:w-64 md:border-t-0 md:border-l dark:border-slate-800 dark:bg-slate-900">
          <LayersPanel shapes={shapes} selectedId={selectedId} theme={theme} onSelect={selectFromList} onDelete={deleteShape} />
          <p className="mt-auto hidden text-xs leading-relaxed text-slate-500 md:block dark:text-slate-400">
            Select a shape, then use the arrow keys to nudge it (Shift = 10px), pick a colour to recolour it, or press Delete. Everything is saved in this browser.
          </p>
        </aside>
      </div>
    </div>
  );
}
