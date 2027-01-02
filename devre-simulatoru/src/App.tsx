import { useEffect } from 'react';
import { Canvas } from './components/Canvas';
import { Header } from './components/Header';
import { Icon } from './components/Icon';
import { ItemPanel } from './components/ItemPanel';
import { Palette } from './components/Palette';
import { TablePanel } from './components/TablePanel';
import { Timeline } from './components/Timeline';
import { circuitAt } from './engine/circuit';
import { save } from './lib/storage';
import { StoreProvider, useLatch, useLatchStore } from './state/context';
import type { Store, Tab } from './state/store';

const TABS: [Tab, string][] = [
  ['timing', 'Timing'],
  ['table', 'Truth table'],
  ['item', 'Selected'],
];

export default function App({ store }: { store: Store }) {
  useClock(store);
  useAutosave(store);
  useShortcuts(store);
  return (
    <StoreProvider value={store}>
      <div className="flex h-dvh flex-col overflow-hidden">
        <Header />
        <div className="flex min-h-0 flex-1 max-lg:flex-col">
          <Palette />
          <main className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="relative min-h-0 flex-1 overflow-hidden">
              <Canvas />
              <Place />
              <Zoom />
              <EmptyHint />
              <Message />
            </div>
            <Dock />
          </main>
          <aside aria-label="Details" className="w-80 shrink-0 overflow-y-auto border-l border-line bg-panel max-lg:hidden">
            <ItemPanel />
            <TablePanel />
          </aside>
        </div>
      </div>
    </StoreProvider>
  );
}

/** Timing below the circuit. On small screens the two panels from the right side live here too. */
function Dock() {
  const store = useLatchStore();
  const tab = useLatch((state) => state.tab);
  return (
    <div className="flex h-64 shrink-0 flex-col border-t border-line bg-panel max-lg:h-[42%]">
      <div className="flex border-b border-line px-2 lg:hidden" role="tablist" aria-label="Panels">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`-mb-px h-10 border-b-2 px-3 font-medium ${tab === id ? 'border-ink' : 'border-transparent text-muted'}`}
            onClick={() => store.getState().setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className={`min-h-0 flex-1 ${tab === 'timing' ? '' : 'max-lg:hidden'}`}>
        <Timeline />
      </div>
      {tab !== 'timing' && <div className="min-h-0 flex-1 overflow-y-auto lg:hidden">{tab === 'table' ? <TablePanel /> : <ItemPanel />}</div>}
    </div>
  );
}

/** Name of the circuit on screen, and the way back out of a part. */
function Place() {
  const store = useLatchStore();
  const design = useLatch((state) => state.design);
  const path = useLatch((state) => state.path);
  const tip = useLatch((state) => state.tip);
  const { leave, rename } = store.getState();
  return (
    <div className="pointer-events-none absolute top-2 left-2 max-w-[calc(100%-1rem)]">
      <div className="pointer-events-auto flex w-fit max-w-full items-center gap-1 overflow-x-auto whitespace-nowrap">
        {path.map((_, depth) => (
          <span key={depth} className="flex items-center gap-1">
            <button type="button" className="rounded px-1.5 py-1 font-medium text-cause hover:underline" onClick={() => leave(depth)}>
              {circuitAt(design, path.slice(0, depth))!.name}
            </button>
            <span aria-hidden="true">/</span>
          </span>
        ))}
        <input
          aria-label="Name of this circuit"
          className="field-sizing-content h-8 min-w-16 rounded border border-transparent bg-transparent px-1.5 text-base font-semibold hover:border-edge focus:bg-panel"
          maxLength={40}
          value={circuitAt(design, path)!.name}
          onChange={(event) => rename(event.target.value)}
        />
      </div>
      {path.length > 0 ? <p className="w-fit bg-bg px-1.5 text-muted">Changes here apply to every copy of this part.</p> : tip && <p className="w-fit max-w-2xl bg-bg px-1.5 text-muted">{tip}</p>}
    </div>
  );
}

function Zoom() {
  const store = useLatchStore();
  const { zoomBy, fit } = store.getState();
  return (
    <div className="absolute right-3 bottom-3 flex rounded-md border border-line bg-panel">
      <button type="button" className="btn btn-quiet btn-icon" aria-label="Zoom out" onClick={() => zoomBy(0.8)}>
        <Icon name="minus" />
      </button>
      <button type="button" className="btn btn-quiet btn-icon" aria-label="Zoom in" onClick={() => zoomBy(1.25)}>
        <Icon name="plus" />
      </button>
      <button type="button" className="btn btn-quiet btn-icon" aria-label="Show everything" title="Show everything" onClick={fit}>
        <Icon name="fit" />
      </button>
    </div>
  );
}

function EmptyHint() {
  const empty = useLatch((state) => state.circuit().nodes.length === 0);
  if (!empty) return null;
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center p-6 text-center">
      <div className="max-w-sm">
        <p className="text-lg font-semibold">Nothing here yet</p>
        <p className="mt-1 text-muted">Add a switch, a gate and a lamp from the list, then drag from pin to pin to connect them.</p>
      </div>
    </div>
  );
}

function Message() {
  const store = useLatchStore();
  const message = useLatch((state) => state.message);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => store.getState().say(null), 6000);
    return () => clearTimeout(timer);
  }, [message, store]);
  return (
    <div role="status" className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-16">
      {message && <p className="rounded-md bg-ink px-3 py-2 text-panel shadow-lg">{message}</p>}
    </div>
  );
}

/** Turns real time into ticks. */
function useClock(store: Store) {
  useEffect(() => {
    let before = performance.now();
    let owed = 0;
    let frame = requestAnimationFrame(function loop(now) {
      const { speed, tick } = store.getState();
      // After a pause in the background, do not catch up on everything at once.
      owed += (Math.min(now - before, 250) / 1000) * speed;
      before = now;
      for (; owed >= 1; owed--) tick();
      frame = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(frame);
  }, [store]);
}

/** Saves a moment after the last change, and when the page is hidden or closed. */
function useAutosave(store: Store) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let warned = false;
    const write = () => {
      clearTimeout(timer);
      timer = undefined;
      const { design, simulator, say } = store.getState();
      const saved = save({ design, levels: simulator.snapshot() });
      if (!saved && !warned) say('The browser could not save this circuit. Use File, Save as a file to keep it.');
      warned = !saved;
    };
    const unsubscribe = store.subscribe((state, previous) => {
      if (state.design === previous.design) return;
      clearTimeout(timer);
      timer = setTimeout(write, 400);
    });
    window.addEventListener('pagehide', write);
    return () => {
      if (timer !== undefined) write();
      unsubscribe();
      window.removeEventListener('pagehide', write);
    };
  }, [store]);
}

function useShortcuts(store: Store) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Text fields keep their own keys.
      if (event.altKey || (event.target as Element).closest?.('input, textarea, select')) return;
      const state = store.getState();
      const key = event.key.toLowerCase();
      const control = event.ctrlKey || event.metaKey;
      if (control && key === 'c' && !window.getSelection()?.isCollapsed) return;
      const actions: Record<string, () => void> = control
        ? { z: event.shiftKey ? state.redo : state.undo, y: state.redo, a: state.selectAll, c: state.copy, v: state.paste, d: state.duplicate }
        : { p: state.playPause, ',': state.stepBack, '.': state.stepForward };
      const action = Object.hasOwn(actions, key) ? actions[key] : undefined;
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [store]);
}
