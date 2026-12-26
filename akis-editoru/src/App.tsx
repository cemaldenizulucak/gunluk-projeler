import { useEffect } from 'react';
import { FlowCanvas, MiniMap } from './components/FlowCanvas';
import { Header } from './components/Header';
import { Icon } from './components/Icon';
import { Inspector } from './components/Inspector';
import { NodePicker } from './components/NodePicker';
import { Palette } from './components/Palette';
import { EXAMPLES } from './data/examples';
import { saveFlow } from './lib/storage';
import { StoreProvider, useFlow, useFlowStore } from './state/context';
import type { FlowStore } from './state/store';

export default function App({ store }: { store: FlowStore }) {
  useAutosave(store);
  useShortcuts(store);
  return (
    <StoreProvider value={store}>
      <div className="flex h-dvh flex-col overflow-hidden">
        <Header />
        <div className="relative flex min-h-0 flex-1">
          <Palette />
          <main className="relative min-w-0 flex-1 overflow-hidden">
            <FlowCanvas />
            <EmptyHint />
            <ViewControls />
            <MiniMap />
            <NodePicker />
            <Message />
          </main>
          <Inspector />
        </div>
      </div>
    </StoreProvider>
  );
}

/** Saves a moment after the last change, and at once when the page is hidden or closed. */
function useAutosave(store: FlowStore) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let warned = false;
    const save = () => {
      if (timer === undefined) return;
      clearTimeout(timer);
      timer = undefined;
      const saved = saveFlow(store.getState().flow);
      if (!saved && !warned) store.getState().say('The browser could not save this flow. Use File, Save as JSON to keep it.');
      warned = !saved;
    };
    const unsubscribe = store.subscribe((state, previous) => {
      if (state.flow === previous.flow) return;
      clearTimeout(timer);
      timer = setTimeout(save, 400);
    });
    window.addEventListener('pagehide', save);
    return () => {
      save();
      unsubscribe();
      window.removeEventListener('pagehide', save);
    };
  }, [store]);
}

function useShortcuts(store: FlowStore) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      // Text fields keep their own undo, copy and paste.
      if ((event.target as Element).closest?.('input, textarea, select')) return;
      const state = store.getState();
      const key = event.key.toLowerCase();
      if (key === 'c' && !window.getSelection()?.isCollapsed) return;
      const actions: Record<string, () => void> = {
        z: event.shiftKey ? state.redo : state.undo,
        y: state.redo,
        a: state.selectAll,
        c: state.copy,
        v: state.paste,
        d: state.duplicate,
        '0': () => state.fit(),
        '+': () => state.zoomBy(1.25),
        '=': () => state.zoomBy(1.25),
        '-': () => state.zoomBy(0.8),
      };
      const action = Object.hasOwn(actions, key) ? actions[key] : undefined;
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [store]);
}

function EmptyHint() {
  const store = useFlowStore();
  const empty = useFlow((state) => state.flow.nodes.length === 0);
  if (!empty) return null;
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center p-6 text-center">
      <div className="pointer-events-auto max-w-sm">
        <h2 className="text-lg font-semibold">Empty canvas</h2>
        <p className="mt-1 text-muted">Double-click anywhere to add a node, or start from an example.</p>
        <button type="button" className="btn btn-primary mt-4" onClick={() => store.getState().open(EXAMPLES[0]!.flow())}>
          Open an example
        </button>
      </div>
    </div>
  );
}

function ViewControls() {
  const store = useFlowStore();
  const zoom = useFlow((state) => state.view.zoom);
  const calculated = useFlow((state) => state.calculated);
  const total = useFlow((state) => state.flow.nodes.length);
  const { zoomBy, fit, arrange } = store.getState();
  return (
    <div className="absolute bottom-3 left-3 flex items-center gap-3">
      <div className="flex items-center rounded-md border border-line bg-panel">
        <button type="button" className="btn btn-quiet px-2" aria-label="Zoom out" onClick={() => zoomBy(0.8)}>
          <Icon name="minus" />
        </button>
        <span className="w-11 text-center text-sm tabular-nums">{Math.round(zoom * 100)}%</span>
        <button type="button" className="btn btn-quiet px-2" aria-label="Zoom in" onClick={() => zoomBy(1.25)}>
          <Icon name="plus" />
        </button>
        <button type="button" className="btn btn-quiet px-2" aria-label="Fit to screen" title="Fit to screen (Ctrl 0)" onClick={() => fit()}>
          <Icon name="fit" />
        </button>
        <button type="button" className="btn btn-quiet px-2.5" title="Place all nodes in order" disabled={total === 0} onClick={arrange}>
          <Icon name="arrange" />
          Arrange
        </button>
      </div>
      {total > 0 && (
        <p className="text-sm text-muted max-sm:hidden" title="Only nodes that depend on a change are calculated again">
          Last change calculated {Math.min(calculated, total)} of {total} nodes
        </p>
      )}
    </div>
  );
}

function Message() {
  const store = useFlowStore();
  const message = useFlow((state) => state.message);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => store.getState().say(null), 6000);
    return () => clearTimeout(timer);
  }, [message, store]);
  return (
    <div role="status" className="pointer-events-none absolute inset-x-0 top-3 z-20 flex justify-center px-3">
      {message && <p className="rounded-md bg-ink px-3 py-2 text-sm text-panel shadow-lg">{message}</p>}
    </div>
  );
}
