import { create } from 'zustand';
import { getEngine } from '../audio/engine';
import { estimateTempo, loudness, overview, toMono, type Loudness, type Tempo } from '../lib/analysis';
import { isAudioFile, trackName } from '../lib/format';
import { DEMO_NAME, renderDemo } from '../lib/synth';
import { useSettings } from './settings';

export interface Track {
  id: string;
  name: string;
  kind: 'demo' | 'file';
  duration: number;
  sampleRate: number;
  channels: number;
  /** Peak per bucket, for the seek-bar overview. */
  overview: number[];
  loudness: Loudness;
  tempo: Tempo | null;
}

interface PlayerState {
  tracks: Track[];
  currentId: string | null;
  playing: boolean;
  position: number;
  /** Names of files being decoded right now. */
  loading: string[];
  errors: string[];
  addFiles: (files: Iterable<File>) => Promise<void>;
  addDemo: () => Promise<void>;
  select: (id: string, autoplay?: boolean) => Promise<void>;
  play: () => Promise<void>;
  pause: () => void;
  toggle: () => Promise<void>;
  seek: (seconds: number) => void;
  seekBy: (delta: number) => void;
  next: (auto?: boolean) => Promise<void>;
  prev: () => Promise<void>;
  remove: (id: string) => void;
  move: (id: string, by: -1 | 1) => void;
  dismissError: (index: number) => void;
  /** Pulls the live position from the engine (called a few times a second while playing). */
  tick: () => void;
}

/** Decoded audio lives outside React state: it is large and never needs to trigger a render. */
const buffers = new Map<string, AudioBuffer>();
let seq = 0;
const newId = () => `t${Date.now().toString(36)}${(seq++).toString(36)}`;

/** Reads a File into an ArrayBuffer (File.arrayBuffer is missing in some older engines and jsdom). */
function readFile(file: File): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') return file.arrayBuffer();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as ArrayBuffer);
    r.onerror = () => reject(r.error ?? new Error('Could not read the file.'));
    r.readAsArrayBuffer(file);
  });
}

function analyse(id: string, name: string, kind: Track['kind'], buf: AudioBuffer): Track {
  const channels = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
  const mono = toMono(channels);
  return {
    id,
    name,
    kind,
    duration: buf.duration,
    sampleRate: buf.sampleRate,
    channels: buf.numberOfChannels,
    overview: overview(mono, 160),
    loudness: loudness(channels),
    tempo: estimateTempo(mono, buf.sampleRate),
  };
}

export const usePlayer = create<PlayerState>()((set, get) => {
  const engine = getEngine();
  engine.onEnded = () => void get().next(true);

  const addTrack = (track: Track, buf: AudioBuffer) => {
    buffers.set(track.id, buf);
    set((s) => ({ tracks: [...s.tracks, track] }));
    if (!get().currentId) {
      engine.load(buf);
      set({ currentId: track.id, position: 0 });
    }
  };

  return {
    tracks: [],
    currentId: null,
    playing: false,
    position: 0,
    loading: [],
    errors: [],

    async addFiles(files) {
      const list = Array.from(files);
      const rejected = list.filter((f) => !isAudioFile(f));
      if (rejected.length) {
        set((s) => ({ errors: [...s.errors, ...rejected.map((f) => `“${f.name}” is not an audio file.`)] }));
      }
      for (const file of list.filter(isAudioFile)) {
        set((s) => ({ loading: [...s.loading, file.name] }));
        try {
          const buf = await engine.decode(await readFile(file));
          addTrack(analyse(newId(), trackName(file.name), 'file', buf), buf);
        } catch {
          set((s) => ({
            errors: [...s.errors, `Couldn't decode “${file.name}”. The file may be damaged, or this browser can't play its format.`],
          }));
        } finally {
          set((s) => {
            const at = s.loading.indexOf(file.name);
            return { loading: s.loading.filter((_, k) => k !== at) };
          });
        }
      }
    },

    async addDemo() {
      const existing = get().tracks.find((t) => t.kind === 'demo');
      if (existing) return get().select(existing.id, true);
      try {
        const sr = engine.sampleRate;
        const channels = renderDemo({ sampleRate: sr });
        const buf = engine.fromChannels(channels, sr);
        const track = analyse(newId(), DEMO_NAME, 'demo', buf);
        addTrack(track, buf);
        await get().select(track.id, true);
      } catch (e) {
        set((s) => ({ errors: [...s.errors, e instanceof Error ? e.message : 'Audio is not available in this browser.'] }));
      }
    },

    async select(id, autoplay = get().playing) {
      const buf = buffers.get(id);
      if (!buf) return;
      engine.load(buf);
      set({ currentId: id, position: 0, playing: false });
      if (autoplay) await get().play();
    },

    async play() {
      if (!get().currentId) return;
      try {
        await engine.play();
        set({ playing: true });
      } catch {
        set((s) => ({ playing: false, errors: [...s.errors, 'Playback was blocked by the browser. Press play again.'] }));
      }
    },

    pause() {
      engine.pause();
      set({ playing: false, position: engine.currentTime });
    },

    async toggle() {
      if (get().playing) get().pause();
      else await get().play();
    },

    seek(seconds) {
      engine.seek(seconds);
      set({ position: engine.currentTime });
    },

    seekBy(delta) {
      get().seek(engine.currentTime + delta);
    },

    async next(auto = false) {
      const { tracks, currentId } = get();
      const i = tracks.findIndex((t) => t.id === currentId);
      if (i < 0) return;
      const repeat = useSettings.getState().repeat;
      if (auto && repeat === 'one') return get().select(tracks[i]!.id, true);
      const last = i === tracks.length - 1;
      if (last && (!auto || repeat === 'all')) return get().select(tracks[0]!.id, auto || get().playing);
      if (last) {
        // Reached the end of the playlist with repeat off: stop at the start of the last track.
        engine.load(buffers.get(tracks[i]!.id)!);
        set({ playing: false, position: 0 });
        return;
      }
      return get().select(tracks[i + 1]!.id, auto || get().playing);
    },

    async prev() {
      const { tracks, currentId } = get();
      // Like most players: "previous" restarts the song unless you are in its first seconds.
      if (engine.currentTime > 3) return get().seek(0);
      const i = tracks.findIndex((t) => t.id === currentId);
      if (i < 0) return;
      const target = tracks[(i - 1 + tracks.length) % tracks.length]!;
      return get().select(target.id, get().playing);
    },

    remove(id) {
      const { tracks, currentId } = get();
      const i = tracks.findIndex((t) => t.id === id);
      if (i < 0) return;
      const rest = tracks.filter((t) => t.id !== id);
      buffers.delete(id);
      set({ tracks: rest });
      if (id !== currentId) return;
      if (!rest.length) {
        engine.pause();
        set({ currentId: null, playing: false, position: 0 });
        return;
      }
      void get().select(rest[Math.min(i, rest.length - 1)]!.id);
    },

    move(id, by) {
      const tracks = [...get().tracks];
      const i = tracks.findIndex((t) => t.id === id);
      const j = i + by;
      if (i < 0 || j < 0 || j >= tracks.length) return;
      [tracks[i], tracks[j]] = [tracks[j]!, tracks[i]!];
      set({ tracks });
    },

    dismissError(index) {
      set((s) => ({ errors: s.errors.filter((_, i) => i !== index) }));
    },

    tick() {
      set({ position: engine.currentTime, playing: engine.playing });
    },
  };
});

/** For tests: forget all tracks and decoded buffers. */
export function resetPlayer(): void {
  buffers.clear();
  usePlayer.setState({ tracks: [], currentId: null, playing: false, position: 0, loading: [], errors: [] });
}
