import { useEffect } from 'react';
import { formatTime, spokenTime } from '../lib/format';
import { usePlayer } from '../store/player';
import { useSettings } from '../store/settings';
import { MuteIcon, NextIcon, PauseIcon, PlayIcon, PrevIcon, RepeatIcon, VolumeIcon } from './Icons';

const REPEAT_NEXT = { off: 'all', all: 'one', one: 'off' } as const;
const REPEAT_LABEL = { off: 'Repeat off', all: 'Repeat all', one: 'Repeat one' } as const;

export function Transport() {
  const { tracks, currentId, playing, position, toggle, next, prev, seek, tick } = usePlayer();
  const { volume, muted, repeat, set } = useSettings();
  const track = tracks.find((t) => t.id === currentId);
  const duration = track?.duration ?? 0;
  const disabled = !track;

  // Poll the engine's clock while playing; 4 updates a second is plenty for a time display.
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [playing, tick]);

  const pct = duration ? (position / duration) * 100 : 0;

  return (
    <section aria-label="Player controls" className="card flex flex-col gap-3">
      <div className="min-w-0">
        <p className="truncate font-semibold" title={track?.name}>
          {track?.name ?? 'No track loaded'}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {track ? `${track.kind === 'demo' ? 'Demo' : 'Local file'} · ${track.channels === 1 ? 'mono' : 'stereo'} · ${(track.sampleRate / 1000).toFixed(1)} kHz` : 'Add a file or try the demo'}
        </p>
      </div>

      <div className="flex items-center gap-3">
        <span className="w-12 text-right text-xs text-slate-500 tabular dark:text-slate-400">{formatTime(position)}</span>
        <div className="relative flex h-10 flex-1 items-center">
          {/* Track overview drawn as an SVG behind the native range input */}
          <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${track?.overview.length || 1} 100`} preserveAspectRatio="none" aria-hidden="true">
            {track?.overview.map((v, i) => (
              <rect
                key={i}
                x={i + 0.15}
                width={0.7}
                y={50 - Math.max(2, v * 46)}
                height={Math.max(4, v * 92)}
                className={(i / track.overview.length) * 100 <= pct ? 'fill-violet-500' : 'fill-slate-300 dark:fill-slate-700'}
              />
            ))}
          </svg>
          <input
            type="range"
            className="seek relative w-full"
            min={0}
            max={duration || 1}
            step={0.1}
            value={Math.min(position, duration || 1)}
            disabled={disabled}
            onChange={(e) => seek(Number(e.target.value))}
            aria-label="Seek"
            aria-valuetext={`${spokenTime(position)} of ${spokenTime(duration)}`}
          />
        </div>
        <span className="w-12 text-xs text-slate-500 tabular dark:text-slate-400">{formatTime(duration)}</span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button type="button" className="icon-btn" onClick={() => void prev()} disabled={disabled} aria-label="Previous (P)" title="Previous (P)">
            <PrevIcon />
          </button>
          <button
            type="button"
            className="grid size-12 place-items-center rounded-full bg-violet-600 text-white shadow-lg shadow-violet-600/30 hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-40 dark:focus-visible:ring-offset-slate-900"
            onClick={() => void toggle()}
            disabled={disabled}
            aria-label={playing ? 'Pause (Space)' : 'Play (Space)'}
            title={playing ? 'Pause (Space)' : 'Play (Space)'}
          >
            {playing ? <PauseIcon width={22} height={22} /> : <PlayIcon width={22} height={22} />}
          </button>
          <button type="button" className="icon-btn" onClick={() => void next()} disabled={disabled} aria-label="Next (N)" title="Next (N)">
            <NextIcon />
          </button>
          <button
            type="button"
            className={`icon-btn relative ${repeat !== 'off' ? 'text-violet-600 dark:text-violet-400' : ''}`}
            onClick={() => set({ repeat: REPEAT_NEXT[repeat] })}
            aria-label={`${REPEAT_LABEL[repeat]} (R)`}
            title={`${REPEAT_LABEL[repeat]} (R)`}
          >
            <RepeatIcon />
            {repeat === 'one' && <span className="absolute top-0.5 right-0.5 text-[9px] font-bold">1</span>}
          </button>
        </div>
        <div className="flex w-full max-w-48 items-center gap-2 sm:w-48">
          <button type="button" className="icon-btn shrink-0" onClick={() => set({ muted: !muted })} aria-label={muted ? 'Unmute (M)' : 'Mute (M)'} aria-pressed={muted} title={muted ? 'Unmute (M)' : 'Mute (M)'}>
            {muted || volume === 0 ? <MuteIcon /> : <VolumeIcon />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={muted ? 0 : volume}
            onChange={(e) => set({ volume: Number(e.target.value), muted: false })}
            aria-label="Volume"
            aria-valuetext={`${Math.round((muted ? 0 : volume) * 100)}%`}
          />
        </div>
      </div>
    </section>
  );
}
