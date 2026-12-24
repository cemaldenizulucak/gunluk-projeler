import { useRef, useState } from 'react';
import { DB_IDS, dbName, type DbId } from '../data/databases';
import { download } from '../lib/format';
import { writeSetting } from '../lib/storage';
import { useApp } from '../state/context';
import { Icon } from './Icon';
import { Menu } from './Menu';

function ThemeButton() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  return (
    <button
      type="button"
      className="btn btn-quiet px-2"
      aria-label={dark ? 'Use light theme' : 'Use dark theme'}
      onClick={() => {
        document.documentElement.classList.toggle('dark', !dark);
        writeSetting('theme', dark ? 'light' : 'dark');
        setDark(!dark);
      }}
    >
      <Icon name={dark ? 'sun' : 'moon'} />
    </button>
  );
}

export function Header({ onFile, onBrowse }: { onFile(file: File): void; onBrowse(): void }) {
  const db = useApp((s) => s.db);
  const status = useApp((s) => s.status);
  const modified = useApp((s) => s.modified);
  const switchDb = useApp((s) => s.switchDb);
  const resetDb = useApp((s) => s.resetDb);
  const exportFile = useApp((s) => s.exportFile);
  const input = useRef<HTMLInputElement>(null);
  const [confirming, setConfirming] = useState(false);
  const idle = status === 'idle';

  return (
    <header className="flex flex-wrap items-center gap-2 border-b border-line bg-panel px-3 py-2">
      <button type="button" className="btn btn-quiet px-2 lg:hidden" aria-label="Tables, practice and history" onClick={onBrowse}>
        <Icon name="menu" />
      </button>
      <h1 className="sr-only mr-2 text-base sm:not-sr-only font-bold tracking-tight">Rowlight</h1>
      <select aria-label="Database" className="field max-w-44" value={db} disabled={!idle && status !== 'failed'} onChange={(e) => { setConfirming(false); void switchDb(e.target.value as DbId); }}>
        {DB_IDS.map((id) => <option key={id} value={id}>{dbName(id)}</option>)}
      </select>
      {modified && !confirming && <button type="button" className="btn btn-quiet px-2 text-muted" disabled={!idle} onClick={() => setConfirming(true)}>Reset</button>}
      {confirming && (
        <span role="group" aria-label="Reset database" className="flex items-center gap-2 text-sm">
          {db === 'own' ? 'Delete all tables?' : 'Undo all changes?'}
          <button type="button" className="btn text-bad" autoFocus onClick={() => { setConfirming(false); void resetDb(); }}>Reset</button>
          <button type="button" className="btn" onClick={() => setConfirming(false)}>Keep</button>
        </span>
      )}
      <div className="ml-auto flex items-center gap-2">
        <input
          ref={input}
          type="file"
          hidden
          data-testid="file-input"
          accept=".csv,.tsv,.txt,.sqlite,.sqlite3,.db"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) onFile(file);
          }}
        />
        <Menu
          label="File"
          disabled={!idle}
          items={[
            { label: 'Import CSV or open SQLite file', detail: 'You can also drop a file on the page', onSelect: () => input.current?.click() },
            {
              label: 'Download this database',
              detail: 'A .sqlite file with all tables',
              onSelect: () => void exportFile().then((bytes) => bytes && download(`${db === 'own' ? 'my-database' : db}.sqlite`, bytes, 'application/vnd.sqlite3')),
            },
          ]}
        >
          File
        </Menu>
        <ThemeButton />
      </div>
    </header>
  );
}
