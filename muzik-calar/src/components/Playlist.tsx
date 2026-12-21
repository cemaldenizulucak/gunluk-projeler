import { useRef, useState, type DragEvent } from 'react';
import { formatDb, formatTime } from '../lib/format';
import { usePlayer } from '../store/player';
import { DownIcon, SparkIcon, TrashIcon, UpIcon, UploadIcon } from './Icons';

export const ACCEPT = 'audio/*,.mp3,.wav,.ogg,.oga,.opus,.m4a,.aac,.flac,.webm';

/** File picker + drop target. `big` is the empty-state version shown before any track exists. */
export function DropZone({ big = false }: { big?: boolean }) {
  const addFiles = usePlayer((s) => s.addFiles);
  const addDemo = usePlayer((s) => s.addDemo);
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (e.dataTransfer.files.length) void addFiles(e.dataTransfer.files);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      data-testid="dropzone"
      className={`rounded-xl border-2 border-dashed text-center transition-colors ${over ? 'border-violet-500 bg-violet-500/10' : 'border-slate-300 dark:border-slate-700'} ${big ? 'px-6 py-10' : 'p-3'}`}
    >
      {big && (
        <>
          <p className="text-lg font-semibold">Drop audio files here</p>
          <p className="mx-auto mt-1 mb-5 max-w-sm text-sm text-slate-500 dark:text-slate-400">
            MP3, WAV, OGG, FLAC or M4A. Files are decoded in your browser and never uploaded anywhere.
          </p>
        </>
      )}
      <div className={`flex flex-wrap justify-center gap-2 ${big ? '' : 'text-sm'}`}>
        <button type="button" className="btn btn-primary" onClick={() => input.current?.click()}>
          <UploadIcon /> {big ? 'Choose files' : 'Add files'}
        </button>
        <button type="button" className="btn" onClick={() => void addDemo()}>
          <SparkIcon /> {big ? 'Play the demo track' : 'Demo'}
        </button>
      </div>
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        multiple
        hidden
        data-testid="file-input"
        onChange={(e) => {
          if (e.target.files?.length) void addFiles(e.target.files);
          e.target.value = '';
        }}
      />
    </div>
  );
}

export function Playlist() {
  const { tracks, currentId, playing, loading, select, remove, move } = usePlayer();
  const current = tracks.find((t) => t.id === currentId);

  return (
    <section aria-labelledby="pl-title" className="card flex min-h-0 flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <h2 id="pl-title" className="label !mb-0">
          Playlist
        </h2>
        <span className="text-xs text-slate-500 tabular dark:text-slate-400">
          {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'} · {formatTime(tracks.reduce((a, t) => a + t.duration, 0))}
        </span>
      </div>
      <DropZone />
      {loading.length > 0 && (
        <p role="status" className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <span className="size-3 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" aria-hidden="true" />
          Decoding {loading.join(', ')}…
        </p>
      )}
      {tracks.length === 0 && !loading.length ? (
        <p className="py-4 text-center text-sm text-slate-500 dark:text-slate-400">No tracks yet.</p>
      ) : (
        <ol className="-mx-1 flex max-h-72 flex-col gap-1 overflow-y-auto px-1 lg:max-h-none">
          {tracks.map((t, i) => {
            const active = t.id === currentId;
            return (
              <li key={t.id} className={`group flex items-center gap-1 rounded-lg ${active ? 'bg-violet-500/10 ring-1 ring-violet-500/40' : 'hover:bg-slate-100 dark:hover:bg-slate-800/60'}`}>
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-2 text-left focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:outline-none"
                  onClick={() => void select(t.id, true)}
                  aria-current={active ? 'true' : undefined}
                  aria-label={`Play ${t.name}`}
                >
                  <span className="w-5 shrink-0 text-center text-xs text-slate-400 tabular" aria-hidden="true">
                    {active && playing ? <Eq /> : i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm ${active ? 'font-semibold text-violet-700 dark:text-violet-300' : ''}`}>{t.name}</span>
                    <span className="block text-xs text-slate-500 tabular dark:text-slate-400">
                      {formatTime(t.duration)}
                      {t.tempo ? ` · ${Math.round(t.tempo.bpm)} BPM` : ''}
                    </span>
                  </span>
                </button>
                <div className="flex shrink-0 pr-1 opacity-100 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                  <button type="button" className="icon-btn !size-7" onClick={() => move(t.id, -1)} disabled={i === 0} aria-label={`Move ${t.name} up`}>
                    <UpIcon width={15} height={15} />
                  </button>
                  <button type="button" className="icon-btn !size-7" onClick={() => move(t.id, 1)} disabled={i === tracks.length - 1} aria-label={`Move ${t.name} down`}>
                    <DownIcon width={15} height={15} />
                  </button>
                  <button type="button" className="icon-btn !size-7 hover:!text-rose-600" onClick={() => remove(t.id)} aria-label={`Remove ${t.name}`}>
                    <TrashIcon width={15} height={15} />
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {current && <TrackStats />}
    </section>
  );
}

function TrackStats() {
  const t = usePlayer((s) => s.tracks.find((x) => x.id === s.currentId))!;
  const items = [
    ['Tempo', t.tempo ? `${t.tempo.bpm.toFixed(1)} BPM` : 'Not detected'],
    ['Peak', formatDb(t.loudness.peakDb)],
    ['RMS', formatDb(t.loudness.rmsDb)],
    ['Dynamics', `${t.loudness.crestDb.toFixed(1)} dB crest`],
  ];
  return (
    <dl className="grid grid-cols-2 gap-2 border-t border-slate-200 pt-3 dark:border-slate-800" aria-label="Track analysis">
      {items.map(([k, v]) => (
        <div key={k} className="rounded-lg bg-slate-100 px-2.5 py-1.5 dark:bg-slate-800/60">
          <dt className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">{k}</dt>
          <dd className="text-sm font-medium tabular">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Eq() {
  return (
    <span className="eq inline-flex h-3 items-end gap-px" aria-hidden="true">
      <i /> <i /> <i />
    </span>
  );
}
