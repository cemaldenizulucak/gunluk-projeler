import { useEffect, useRef, useState, type ReactNode } from 'react';
import { EXAMPLES } from '../data/examples';
import { MAIN } from '../engine/circuit';
import { FileError, formatDesign, parseDesign, toLink } from '../lib/file';
import { setTheme } from '../lib/storage';
import { useLatch, useLatchStore } from '../state/context';
import { Icon } from './Icon';

export const EMPTY = { circuits: { [MAIN]: { id: MAIN, name: 'New circuit', nodes: [], wires: [] } } };

export function Header() {
  const store = useLatchStore();
  const canUndo = useLatch((state) => state.canUndo);
  const canRedo = useLatch((state) => state.canRedo);
  const { undo, redo, open, openExample, say } = store.getState();
  const picker = useRef<HTMLInputElement>(null);

  const saveFile = () => {
    const { design } = store.getState();
    const url = URL.createObjectURL(new Blob([formatDesign(design, 1)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${design.circuits[MAIN]!.name.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase() || 'circuit'}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const copyLink = async () => {
    const link = await toLink(store.getState().design, location.href.split('#')[0]!);
    try {
      await navigator.clipboard.writeText(link);
      say('Link copied. The whole circuit is in it.');
    } catch {
      history.replaceState(null, '', link);
      say('The link is in the address bar. Copy it from there.');
    }
  };
  const openFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      open(parseDesign(await file.text()));
    } catch (error) {
      say(error instanceof FileError ? error.message : 'This file could not be opened.');
    }
  };

  return (
    <header className="z-30 flex h-13 shrink-0 items-center gap-1 border-b border-line bg-panel px-3 max-sm:gap-0 max-sm:px-2">
      <h1 className="mr-2 text-lg font-semibold max-sm:mr-0">Latchwork</h1>
      <Menu label="Examples">
        {(close) =>
          EXAMPLES.map((example) => (
            <MenuItem
              key={example.id}
              onClick={() => {
                openExample(example);
                close();
              }}
            >
              <span className="block font-medium">{example.title}</span>
              <span className="block text-muted">{example.text}</span>
            </MenuItem>
          ))
        }
      </Menu>
      <Menu label="File">
        {(close) =>
          (
            [
              ['New circuit', () => open(EMPTY)],
              ['Open a file', () => picker.current?.click()],
              ['Save as a file', saveFile],
              ['Copy a link', () => void copyLink()],
            ] as const
          ).map(([label, action]) => (
            <MenuItem
              key={label}
              onClick={() => {
                action();
                close();
              }}
            >
              <span className="font-medium">{label}</span>
            </MenuItem>
          ))
        }
      </Menu>
      <input
        ref={picker}
        type="file"
        accept=".json,application/json"
        hidden
        aria-label="Circuit file"
        onChange={(event) => {
          void openFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <div className="ml-auto flex">
        <button type="button" className="btn btn-quiet btn-icon max-sm:w-8" aria-label="Undo" title="Undo (Ctrl Z)" disabled={!canUndo} onClick={undo}>
          <Icon name="undo" />
        </button>
        <button type="button" className="btn btn-quiet btn-icon max-sm:w-8" aria-label="Redo" title="Redo (Ctrl Shift Z)" disabled={!canRedo} onClick={redo}>
          <Icon name="redo" />
        </button>
        <button
          type="button"
          className="btn btn-quiet btn-icon max-sm:w-8"
          aria-label="Light or dark"
          title="Light or dark"
          onClick={() => setTheme(!document.documentElement.classList.contains('dark'))}
        >
          <Icon name="theme" />
        </button>
        <Menu label={<Icon name="help" />} name="Help" right>
          {() => <Help />}
        </Menu>
      </div>
    </header>
  );
}

const HELP: [string, string][] = [
  ['Add', 'Click or drag an item from the list.'],
  ['Connect', 'Drag from one pin to another, or click both.'],
  ['Flip a switch', 'Click it.'],
  ['Open a part', 'Double-click it, or press Enter.'],
  ['Select several', 'Hold Shift and drag.'],
  ['Move around', 'Drag the background. Ctrl and wheel zooms.'],
  ['P', 'Play or pause'],
  [', and .', 'One change back or forward'],
  ['Ctrl C, V, D', 'Copy, paste, duplicate'],
  ['Delete', 'Remove what is selected'],
];

const Help = () => (
  <dl className="space-y-2 p-2">
    {HELP.map(([key, text]) => (
      <div key={key}>
        <dt className="font-medium">{key}</dt>
        <dd className="text-muted">{text}</dd>
      </div>
    ))}
  </dl>
);

function MenuItem({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="block w-full rounded-md px-2.5 py-2 text-left hover:bg-sunken" onClick={onClick}>
      {children}
    </button>
  );
}

function Menu({ label, name, right, children }: { label: ReactNode; name?: string; right?: boolean; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (!box.current?.contains(event.target as globalThis.Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      box.current?.querySelector('button')?.focus();
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button type="button" className={`btn btn-quiet ${name ? 'btn-icon' : 'max-sm:gap-0.5 max-sm:px-2'}`} aria-label={name} title={name} aria-expanded={open} onClick={() => setOpen(!open)}>
        {label}
        {!name && <Icon name="down" size={14} />}
      </button>
      {open && (
        <div
          className={`absolute top-full z-40 mt-1 max-h-[calc(100dvh-5rem)] w-80 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-lg border border-edge bg-panel p-1 shadow-xl ${right ? 'right-0' : 'left-0 max-sm:fixed max-sm:top-13 max-sm:left-3'}`}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
