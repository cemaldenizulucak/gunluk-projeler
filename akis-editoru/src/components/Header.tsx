import { useRef, useState } from 'react';
import { EXAMPLES } from '../data/examples';
import { fromFile, toFile } from '../flow/file';
import { toWorld } from '../flow/viewport';
import { currentColor, flowToSvg } from '../lib/exportSvg';
import { download, saveTheme } from '../lib/storage';
import { useFlow, useFlowStore } from '../state/context';
import { Help } from './Help';
import { Icon } from './Icon';
import { Menu } from './Menu';

export function Header() {
  const store = useFlowStore();
  const canUndo = useFlow((state) => state.past.length > 0);
  const canRedo = useFlow((state) => state.future.length > 0);
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const file = useRef<HTMLInputElement>(null);
  const { undo, redo, open, say, openPicker } = store.getState();

  const toggleTheme = () => {
    document.documentElement.classList.toggle('dark', !dark);
    saveTheme(dark ? 'light' : 'dark');
    setDark(!dark);
  };
  const saveSvg = async () => {
    const { flow, results } = store.getState();
    try {
      download('flow.svg', await flowToSvg(flow, results, currentColor), 'image/svg+xml');
    } catch {
      say('The picture could not be made. Check your connection and try again.');
    }
  };
  const openFile = async (chosen: File | undefined) => {
    if (!chosen) return;
    try {
      open(fromFile(await chosen.text()));
      say(`Opened ${chosen.name}. Undo brings the previous flow back.`);
    } catch (error) {
      say(error instanceof Error ? error.message : 'This file could not be opened.');
    }
  };

  return (
    <header className="flex h-13 shrink-0 items-center gap-1.5 border-b border-line bg-panel px-3 max-sm:gap-1 max-sm:px-2">
      <h1 className="flex sm:mr-2 items-center gap-2 text-lg font-bold tracking-tight">
        <svg viewBox="0 0 24 24" className="size-6" aria-hidden="true">
          <path d="M5 7c8 0 6 10 14 10" fill="none" stroke="var(--table)" strokeWidth={3} strokeLinecap="round" />
          <rect x={1.5} y={3.5} width={7} height={7} rx={1.5} fill="var(--ink)" />
          <circle cx={19} cy={17} r={3.7} fill="var(--number)" />
        </svg>
        <span className="max-sm:sr-only">Millrace</span>
      </h1>
      <Menu label="Examples" align="left" items={EXAMPLES.map((example) => ({ label: example.title, detail: example.detail, onSelect: () => open(example.flow()) }))}>
        Examples
      </Menu>
      <button type="button" className="btn btn-quiet px-2" aria-label="Undo" title="Undo (Ctrl Z)" disabled={!canUndo} onClick={undo}>
        <Icon name="undo" />
      </button>
      <button type="button" className="btn btn-quiet px-2" aria-label="Redo" title="Redo (Ctrl Y)" disabled={!canRedo} onClick={redo}>
        <Icon name="redo" />
      </button>
      <span className="flex-1" />
      <button
        type="button"
        className="btn btn-primary px-2 md:hidden"
        aria-label="Add a node"
        onClick={() => {
          const { view, screen } = store.getState();
          const middle = { x: screen.width / 2, y: screen.height / 3 };
          openPicker({ at: toWorld(view, middle), screen: { x: screen.width, y: 8 } });
        }}
      >
        <Icon name="plus" />
      </button>
      <Menu
        label="File"
        items={[
          { label: 'New flow', detail: 'Start with an empty canvas', onSelect: () => open({ nodes: [], edges: [] }) },
          { label: 'Open…', detail: 'A flow saved as JSON', onSelect: () => file.current?.click() },
          { label: 'Save as JSON', detail: 'Can be opened here again', onSelect: () => download('flow.json', toFile(store.getState().flow), 'application/json') },
          { label: 'Save as SVG', detail: 'A picture of the whole flow', onSelect: () => void saveSvg() },
        ]}
      >
        File
      </Menu>
      <input
        ref={file}
        type="file"
        accept=".json,application/json"
        className="hidden"
        aria-label="Open a flow file"
        onChange={(event) => {
          void openFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <button type="button" className="btn btn-quiet px-2 max-sm:hidden" popoverTarget="help">
        Help
      </button>
      <Help />
      <button type="button" className="btn btn-quiet px-2" aria-label={dark ? 'Use light theme' : 'Use dark theme'} onClick={toggleTheme}>
        <Icon name={dark ? 'sun' : 'moon'} />
      </button>
    </header>
  );
}
