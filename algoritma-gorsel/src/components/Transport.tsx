import type { Playback } from '../hooks';
import { formatNumber } from '../lib/describe';
import { EndIcon, PauseIcon, PlayIcon, StartIcon, StepBackIcon, StepFwdIcon } from './Icons';

export function Transport({ pb }: { pb: Playback }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div className="flex items-center gap-1">
        <button type="button" className="icon-btn" onClick={() => pb.seek(0)} disabled={pb.index === 0} aria-label="Go to start" title="Start (Home)">
          <StartIcon />
        </button>
        <button type="button" className="icon-btn" onClick={() => pb.step(-1)} disabled={pb.index === 0} aria-label="Step back" title="Step back (←)">
          <StepBackIcon />
        </button>
        <button type="button" className="btn btn-primary min-w-24" onClick={pb.toggle} aria-keyshortcuts="Space">
          {pb.playing ? <PauseIcon /> : <PlayIcon />}
          {pb.playing ? 'Pause' : pb.index >= pb.last && pb.last > 0 ? 'Replay' : 'Play'}
        </button>
        <button type="button" className="icon-btn" onClick={() => pb.step(1)} disabled={pb.index >= pb.last} aria-label="Step forward" title="Step forward (→)">
          <StepFwdIcon />
        </button>
        <button type="button" className="icon-btn" onClick={() => pb.seek(pb.last)} disabled={pb.index >= pb.last} aria-label="Go to end" title="End (End)">
          <EndIcon />
        </button>
      </div>
      <label className="flex min-w-48 flex-1 items-center gap-3 text-sm">
        <span className="sr-only">Step</span>
        <input type="range" min={0} max={pb.last} value={pb.index} onChange={(e) => pb.seek(Number(e.target.value))} aria-label="Step" />
        <span className="tabular shrink-0 text-slate-500 dark:text-slate-400">
          {formatNumber(pb.index)} / {formatNumber(pb.last)}
        </span>
      </label>
    </div>
  );
}
