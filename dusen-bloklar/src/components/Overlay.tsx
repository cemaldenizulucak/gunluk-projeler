import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MODES, type Mode } from '../engine/game';
import type { Replay } from '../engine/replay';
import type { Result } from '../engine/session';
import type { Challenge } from '../lib/challenge';
import { formatFrames, formatScore, MODE_INFO, plural } from '../lib/format';

interface ShellProps {
  title: string;
  /** Focus the title instead of a button, so a Space still being mashed can't press anything. */
  focusTitle?: boolean;
  children: ReactNode;
}

function Shell({ title, focusTitle = false, children }: ShellProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusTitle) heading.current?.focus();
  }, [focusTitle]);
  return (
    <div className="absolute inset-0 grid place-items-center overflow-y-auto rounded-lg bg-stone-950/85 p-4 text-stone-100">
      <section aria-label={title} className="w-full max-w-72 space-y-4 text-center">
        <h2 ref={heading} tabIndex={-1} className="text-2xl font-extrabold outline-none">{title}</h2>
        {children}
      </section>
    </div>
  );
}

const SECONDARY = 'btn border-stone-600 bg-stone-900 text-stone-100 hover:bg-stone-800';

interface StartProps {
  mode: Mode;
  challenge: Challenge | null;
  onMode: (mode: Mode) => void;
  onStart: () => void;
  onDemo: () => void;
  onDropChallenge: () => void;
}

export function StartOverlay({ mode, challenge, onMode, onStart, onDemo, onDropChallenge }: StartProps) {
  if (challenge) {
    return (
      <Shell title="You've been challenged">
        <p className="text-sm text-stone-300">
          {MODE_INFO[challenge.mode].name} on seed <span className="font-mono">{challenge.seed}</span>: the same rocks, in the same order.
        </p>
        <div className="grid gap-2">
          <button className="btn btn-primary py-2.5" onClick={onStart} autoFocus>Accept challenge</button>
          <button className={SECONDARY} onClick={onDropChallenge}>Play something else</button>
        </div>
      </Shell>
    );
  }
  return (
    <Shell title="Strata">
      <p className="text-sm text-stone-300">
        Fill a layer to clear it. Loose ground then falls, and can fill the next layer by itself.
        Clear 4 crystals to earn a drill.
      </p>
      <fieldset>
        <legend className="sr-only">Mode</legend>
        <div className="flex flex-wrap justify-center gap-1.5">
          {MODES.map((m) => (
            <label key={m} className="chip">
              <input type="radio" name="mode" className="sr-only" checked={m === mode} onChange={() => onMode(m)} />
              {MODE_INFO[m].name}
            </label>
          ))}
        </div>
      </fieldset>
      <p className="min-h-10 text-sm text-stone-300">{MODE_INFO[mode].hint}</p>
      <div className="grid gap-2">
        <button className="btn btn-primary py-2.5" onClick={onStart} autoFocus>Start digging</button>
        <button className={SECONDARY} onClick={onDemo}>Watch a demo</button>
      </div>
    </Shell>
  );
}

export function PauseOverlay({ replaying, onResume, onQuit }: { replaying: boolean; onResume: () => void; onQuit: () => void }) {
  return (
    <Shell title="Paused">
      <div className="grid gap-2">
        <button className="btn btn-primary py-2.5" onClick={onResume} autoFocus>Resume</button>
        <button className={SECONDARY} onClick={onQuit}>{replaying ? 'Leave replay' : 'End run'}</button>
      </div>
    </Shell>
  );
}

interface FinishProps {
  result: Result;
  rank: number | null;
  shareText: string;
  onAgain: () => void;
  onMenu: () => void;
  onWatch: (replay: Replay) => void;
}

export function FinishOverlay({ result, rank, shareText, onAgain, onMenu, onWatch }: FinishProps) {
  const [copied, setCopied] = useState<'idle' | 'done' | 'failed'>('idle');
  const share = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied('done');
    } catch {
      setCopied('failed');
    }
  };
  return (
    <Shell title={result.won ? 'Sprint finished' : 'Buried'} focusTitle>
      <div>
        <p className="tabular text-4xl font-extrabold text-amber-400">
          {result.won ? formatFrames(result.frames) : formatScore(result.score)}
        </p>
        <p className="mt-1 text-sm text-stone-300">
          {plural(result.layers, 'layer')}
          {result.bestChain > 1 && ` · best chain ×${result.bestChain}`}
          {!result.won && ` · ${formatFrames(result.frames)}`}
        </p>
        {rank !== null && (
          <p className="mt-2 text-sm font-semibold text-cyan-300">{rank === 1 ? 'New best run!' : `Number ${rank} in your top five`}</p>
        )}
      </div>
      <div className="grid gap-2">
        <button className="btn btn-primary py-2.5" onClick={onAgain}>Play again</button>
        <button className={SECONDARY} onClick={() => onWatch(result.replay)}>Watch replay</button>
        <button className={SECONDARY} onClick={share}>{copied === 'done' ? 'Copied' : 'Copy result and challenge link'}</button>
        <button className={SECONDARY} onClick={onMenu}>Change mode</button>
      </div>
      {copied === 'failed' && (
        <div role="alert" className="text-left text-xs text-stone-300">
          The browser blocked copying. Select the text instead:
          <textarea readOnly rows={3} aria-label="Result text" className="mt-1 w-full rounded bg-stone-900 p-2" value={shareText} />
        </div>
      )}
    </Shell>
  );
}

export function ReplayEndOverlay({ onAgain, onMenu }: { onAgain: () => void; onMenu: () => void }) {
  return (
    <Shell title="Replay finished">
      <div className="grid gap-2">
        <button className="btn btn-primary py-2.5" onClick={onMenu} autoFocus>Play a run</button>
        <button className={SECONDARY} onClick={onAgain}>Watch again</button>
      </div>
    </Shell>
  );
}
