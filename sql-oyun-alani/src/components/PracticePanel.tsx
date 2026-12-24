import { CHALLENGES, type Challenge } from '../data/challenges';
import { dbName } from '../data/databases';
import { useApp } from '../state/context';
import { Icon } from './Icon';

const LEVELS = { 1: 'Easy', 2: 'Medium', 3: 'Hard' } as const;

export function PracticePanel({ onChoose }: { onChoose(challenge: Challenge): void }) {
  const solved = useApp((s) => s.solved);
  const current = useApp((s) => s.challenge);
  const busy = useApp((s) => s.status !== 'idle');
  return (
    <div className="p-3">
      <p className="text-sm text-muted">
        Write a query for each task. Your result is compared with the expected one. {solved.length} of {CHALLENGES.length} solved.
      </p>
      {(['coffee', 'bikes'] as const).map((db) => (
        <section key={db} className="mt-4">
          <h3 className="text-sm font-semibold">{dbName(db)}</h3>
          <ul className="mt-1">
            {CHALLENGES.filter((challenge) => challenge.db === db).map((challenge) => (
              <li key={challenge.id}>
                <button
                  type="button"
                  disabled={busy}
                  aria-current={current?.id === challenge.id || undefined}
                  onClick={() => onChoose(challenge)}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-sunken aria-[current]:bg-accent-soft"
                >
                  <span className={`grid size-4 place-items-center rounded-full border ${solved.includes(challenge.id) ? 'border-accent bg-accent text-accent-ink' : 'border-muted'}`}>
                    {solved.includes(challenge.id) && <Icon name="check" className="size-3" />}
                  </span>
                  <span>{challenge.title}{solved.includes(challenge.id) && <> <span className="sr-only">(solved)</span></>}</span>
                  <span className="ml-auto text-xs text-muted">{LEVELS[challenge.level]}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
