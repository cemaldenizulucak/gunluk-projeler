import { useState } from 'react';
import type { Challenge } from '../data/challenges';
import type { HistoryEntry } from '../state/store';
import { HistoryPanel } from './HistoryPanel';
import { PracticePanel } from './PracticePanel';
import { SchemaPanel } from './SchemaPanel';

const TABS = ['Tables', 'Practice', 'History'] as const;

export interface SidebarActions {
  onInsert(text: string): void;
  onPreview(table: string): void;
  onChoose(challenge: Challenge): void;
  onUse(entry: HistoryEntry): void;
}

export function Sidebar({ onInsert, onPreview, onChoose, onUse }: SidebarActions) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Tables');
  return (
    <div className="flex h-full flex-col bg-panel">
      <div role="tablist" aria-label="Side panel" className="flex border-b border-line px-2">
        {TABS.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={tab === name}
            onClick={() => setTab(name)}
            className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-medium ${tab === name ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink'}`}
          >
            {name}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={tab} className="min-h-0 flex-1 overflow-y-auto">
        {tab === 'Tables' && <SchemaPanel onInsert={onInsert} onPreview={onPreview} />}
        {tab === 'Practice' && <PracticePanel onChoose={onChoose} />}
        {tab === 'History' && <HistoryPanel onUse={onUse} />}
      </div>
    </div>
  );
}
