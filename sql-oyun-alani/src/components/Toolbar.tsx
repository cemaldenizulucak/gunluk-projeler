import { useEffect, useState } from 'react';
import { useApp } from '../state/context';
import { Icon } from './Icon';

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(since);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, []);
  return <span className="text-sm text-muted tabular">{((Math.max(now, since) - since) / 1000).toFixed(1)} s</span>;
}

export function Toolbar({ onRun, onRunAll, onExplain, onShare }: { onRun(): void; onRunAll(): void; onExplain(): void; onShare(): void }) {
  const status = useApp((s) => s.status);
  const since = useApp((s) => s.runningSince);
  const inTransaction = useApp((s) => s.inTransaction);
  const stop = useApp((s) => s.stop);
  const idle = status === 'idle';
  return (
    <div role="toolbar" aria-label="Query" className="flex flex-wrap items-center gap-2 border-y border-line bg-panel px-3 py-2">
      {status === 'running' ? (
        <>
          <button type="button" className="btn border-bad text-bad" onClick={stop}><Icon name="stop" className="size-3.5" />Stop</button>
          <Elapsed since={since} />
        </>
      ) : (
        <>
          <button type="button" className="btn btn-primary" disabled={!idle} title="Ctrl+Enter" onClick={onRun}><Icon name="run" className="size-3.5" />Run</button>
          <button type="button" className="btn" disabled={!idle} title="Ctrl+Shift+Enter" onClick={onRunAll}>Run all</button>
          <button type="button" className="btn" disabled={!idle} title="Show how SQLite will run the marked statement" onClick={onExplain}>Explain</button>
        </>
      )}
      {inTransaction && <span className="rounded bg-warn-soft px-2 py-0.5 text-xs text-warn">Transaction open, not saved until COMMIT</span>}
      <button type="button" className="btn btn-quiet ml-auto" onClick={onShare}>Copy link</button>
    </div>
  );
}
