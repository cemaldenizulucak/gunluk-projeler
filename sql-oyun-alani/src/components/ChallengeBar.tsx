import { useState } from 'react';
import type { Challenge } from '../data/challenges';
import { useApp } from '../state/context';
import { Icon } from './Icon';

/** The chosen practice task, above the editor. Rendered with a key, so hints close when the task changes. */
export function ChallengeBar({ challenge, onCheck }: { challenge: Challenge; onCheck(): void }) {
  const [reveal, setReveal] = useState<'none' | 'hint' | 'solution'>('none');
  const choose = useApp((s) => s.chooseChallenge);
  const idle = useApp((s) => s.status === 'idle');
  return (
    <section aria-label="Practice task" className="border-b border-line bg-accent-soft/60 px-4 py-3 text-sm">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{challenge.title}</h2>
          <p className="mt-0.5 max-w-prose">{challenge.task}</p>
        </div>
        <button type="button" className="rounded p-1 hover:bg-panel" aria-label="Close task" onClick={() => void choose(null)}>
          <Icon name="close" />
        </button>
      </div>
      {reveal !== 'none' && <p className="mt-2 max-w-prose text-muted">{challenge.hint}</p>}
      {reveal === 'solution' && <pre className="mt-2 max-h-40 overflow-auto rounded-md bg-panel p-3 font-mono text-xs">{challenge.solution}</pre>}
      <div className="mt-2.5 flex gap-2">
        <button type="button" className="btn btn-primary" disabled={!idle} onClick={onCheck}>Check answer</button>
        {reveal === 'none' && <button type="button" className="btn" onClick={() => setReveal('hint')}>Hint</button>}
        {reveal === 'hint' && <button type="button" className="btn" onClick={() => setReveal('solution')}>Show solution</button>}
      </div>
    </section>
  );
}
