import { useState } from 'react';
import type { SavedPalette } from '../lib/storage';
import { CloseIcon } from './Icons';

interface Props {
  saved: SavedPalette[];
  onSave: (name: string) => void;
  onLoad: (p: SavedPalette) => void;
  onDelete: (id: string) => void;
}

export function SavedPanel({ saved, onSave, onLoad, onDelete }: Props) {
  const [name, setName] = useState('');
  const trimmed = name.trim();
  return (
    <section className="card" aria-labelledby="saved-title">
      <h2 id="saved-title" className="mb-3 font-semibold">Saved palettes</h2>
      <form
        className="mb-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          onSave(trimmed || `Palette ${saved.length + 1}`);
          setName('');
        }}
      >
        <label htmlFor="palette-name" className="sr-only">Palette name</label>
        <input
          id="palette-name"
          className="field"
          placeholder={`Palette ${saved.length + 1}`}
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className="btn btn-primary shrink-0">Save</button>
      </form>
      {saved.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          No saved palettes yet. Generate one you like and save it here; it stays in this browser.
        </p>
      ) : (
        <ul className="flex max-h-80 flex-col gap-2 overflow-y-auto" aria-label="Saved palettes">
          {saved.map((p) => (
            <li key={p.id} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onLoad(p)}
                className="flex min-w-0 flex-1 flex-col gap-1 rounded-lg p-1.5 text-left hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none dark:hover:bg-slate-800"
                aria-label={`Load ${p.name}`}
              >
                <span className="flex h-6 overflow-hidden rounded">
                  {p.colors.map((c, i) => (
                    <span key={i} className="flex-1" style={{ backgroundColor: c }} />
                  ))}
                </span>
                <span className="truncate text-sm">{p.name}</span>
              </button>
              <button type="button" className="icon-btn" aria-label={`Delete ${p.name}`} title="Delete" onClick={() => onDelete(p.id)}>
                <CloseIcon />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
