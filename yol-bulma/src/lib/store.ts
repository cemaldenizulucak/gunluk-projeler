import { create } from 'zustand';
import { ALGORITHM_IDS, compareAll, search, type Algorithm, type ComparisonRow, type SearchResult } from './algorithms';
import { clearCells, createGrid, EMPTY, moveEndpoint, remapIndex, setCell, SIZES, WALL, WEIGHT, type Cell, type Grid, type SizeName } from './grid';
import { generateMaze, randomFill } from './maze';
import { decodeGrid, encodeGrid, gridFromHash } from './share';

export type Tool = 'wall' | 'weight' | 'erase';
export type Speed = 'slow' | 'normal' | 'fast';
export type Status = 'idle' | 'running' | 'paused' | 'done';
export type Theme = 'light' | 'dark';

/** Cells revealed per animation frame (~60 fps). */
export const SPEED_STEPS: Record<Speed, number> = { slow: 1, normal: 3, fast: 10 };

export interface Settings {
  algorithm: Algorithm;
  diagonal: boolean;
  speed: Speed;
  tool: Tool;
  size: SizeName;
  theme: Theme;
}

export interface LabState extends Settings {
  grid: Grid;
  result: SearchResult | null;
  /** How many animation steps are shown: visited cells first, then path cells. */
  frame: number;
  status: Status;
  computeMs: number;
  comparison: ComparisonRow[] | null;
  /** Set when the grid came from a share link. */
  loadedFromLink: boolean;

  run: () => void;
  pause: () => void;
  resume: () => void;
  step: () => void;
  tick: (n: number) => void;
  skip: () => void;
  clearPath: () => void;
  clearBoard: (what: 'walls' | 'all') => void;
  paint: (i: number, value: Cell) => void;
  moveEndpoint: (which: 'start' | 'goal', i: number) => void;
  maze: (seed?: number) => void;
  scatter: (seed?: number) => void;
  setSize: (size: SizeName) => void;
  setGrid: (grid: Grid) => void;
  compare: () => void;
  set: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
}

export const STORAGE_KEY = 'pathfinder-lab:v1';

export const totalFrames = (r: SearchResult | null) => (r ? r.visited.length + r.path.length : 0);

const randomSeed = () => Math.floor(Math.random() * 2 ** 31);

function timedSearch(grid: Grid, s: Settings) {
  const t0 = performance.now();
  const result = search(grid, s.algorithm, { diagonal: s.diagonal });
  return { result, computeMs: performance.now() - t0 };
}

const DEFAULTS: Settings = { algorithm: 'astar', diagonal: false, speed: 'normal', tool: 'wall', size: 'medium', theme: 'light' };

function loadInitial(): Pick<LabState, keyof Settings | 'grid' | 'loadedFromLink'> {
  let settings = { ...DEFAULTS };
  let grid: Grid | null = null;
  try {
    settings.theme = window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    if (window.innerWidth < 640) settings.size = 'small';
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<Settings> & { grid?: string };
      settings = { ...settings, ...validSettings(saved) };
      grid = saved.grid ? decodeGrid(saved.grid) : null;
    }
  } catch {
    /* broken storage: start fresh */
  }
  const linked = typeof location !== 'undefined' ? gridFromHash(location.hash) : null;
  if (linked) {
    grid = linked;
    settings.size = sizeOf(linked) ?? settings.size;
  }
  if (!grid || !sizeOf(grid)) grid = createGrid(SIZES[settings.size].rows, SIZES[settings.size].cols);
  settings.size = sizeOf(grid)!;
  return { ...settings, grid, loadedFromLink: Boolean(linked) };
}

function validSettings(s: Partial<Settings>): Partial<Settings> {
  const out: Partial<Settings> = {};
  if (s.algorithm && ALGORITHM_IDS.includes(s.algorithm)) out.algorithm = s.algorithm;
  if (typeof s.diagonal === 'boolean') out.diagonal = s.diagonal;
  if (s.speed && s.speed in SPEED_STEPS) out.speed = s.speed;
  if (s.tool && ['wall', 'weight', 'erase'].includes(s.tool)) out.tool = s.tool;
  if (s.size && s.size in SIZES) out.size = s.size;
  if (s.theme === 'light' || s.theme === 'dark') out.theme = s.theme;
  return out;
}

function sizeOf(grid: Grid): SizeName | undefined {
  return (Object.keys(SIZES) as SizeName[]).find((k) => SIZES[k].rows === grid.rows && SIZES[k].cols === grid.cols);
}

/** Starting state (from storage or a share link). Also used to reset the store in tests. */
export function freshState() {
  return { ...loadInitial(), result: null, frame: 0, status: 'idle' as Status, computeMs: 0, comparison: null };
}

export const useLab = create<LabState>()((set, get) => {
  /** After a grid edit: a finished run updates instantly, a running one is dropped. */
  const afterEdit = (grid: Grid) => {
    const s = get();
    if (grid === s.grid) return;
    if (s.status === 'done') {
      const { result, computeMs } = timedSearch(grid, s);
      set({ grid, result, computeMs, frame: totalFrames(result), comparison: null });
    } else {
      set({ grid, result: null, frame: 0, status: 'idle', comparison: null });
    }
  };

  return {
    ...freshState(),

    run: () => {
      const s = get();
      const { result, computeMs } = timedSearch(s.grid, s);
      set({ result, computeMs, frame: 0, status: 'running' });
    },
    pause: () => get().status === 'running' && set({ status: 'paused' }),
    resume: () => get().status === 'paused' && set({ status: 'running' }),
    step: () => {
      const s = get();
      if (s.status === 'idle' || s.status === 'done') {
        const { result, computeMs } = timedSearch(s.grid, s);
        set({ result, computeMs, frame: 1, status: totalFrames(result) <= 1 ? 'done' : 'paused' });
        return;
      }
      set({ status: 'paused' });
      get().tick(1);
    },
    tick: (n) => {
      const s = get();
      if (!s.result) return;
      const total = totalFrames(s.result);
      const frame = Math.min(total, s.frame + n);
      set(frame >= total ? { frame, status: 'done' } : { frame });
    },
    skip: () => {
      const s = get();
      if (s.result) set({ frame: totalFrames(s.result), status: 'done' });
      else {
        const { result, computeMs } = timedSearch(s.grid, s);
        set({ result, computeMs, frame: totalFrames(result), status: 'done' });
      }
    },
    clearPath: () => set({ result: null, frame: 0, status: 'idle', comparison: null }),
    clearBoard: (what) => {
      const grid = clearCells(get().grid, what === 'walls' ? (c) => c === WEIGHT : () => false);
      set({ grid, result: null, frame: 0, status: 'idle', comparison: null });
    },
    paint: (i, value) => afterEdit(setCell(get().grid, i, value)),
    moveEndpoint: (which, i) => afterEdit(moveEndpoint(get().grid, which, i)),
    maze: (seed = randomSeed()) => set({ grid: generateMaze(get().grid, seed), result: null, frame: 0, status: 'idle', comparison: null }),
    scatter: (seed = randomSeed()) =>
      set({ grid: randomFill(get().grid, seed, 0.25, 0.08), result: null, frame: 0, status: 'idle', comparison: null }),
    setSize: (size) => {
      const old = get().grid;
      const { rows, cols } = SIZES[size];
      const fresh = createGrid(rows, cols);
      let start = remapIndex(old, fresh, old.start);
      let goal = remapIndex(old, fresh, old.goal);
      if (start === goal) ({ start, goal } = fresh);
      set({ size, grid: { ...fresh, start, goal }, result: null, frame: 0, status: 'idle', comparison: null });
    },
    setGrid: (grid) => set({ grid, size: sizeOf(grid) ?? get().size, result: null, frame: 0, status: 'idle', comparison: null }),
    compare: () => {
      const s = get();
      set({ comparison: compareAll(s.grid, { diagonal: s.diagonal }) });
    },
    set: (key, value) => {
      set({ [key]: value } as Partial<LabState>);
      // Algorithm or movement changes re-run a finished search so the board stays truthful.
      if ((key === 'algorithm' || key === 'diagonal') && get().status !== 'idle') {
        const s = get();
        const { result, computeMs } = timedSearch(s.grid, s);
        set({ result, computeMs, frame: totalFrames(result), status: 'done', comparison: key === 'diagonal' ? null : s.comparison });
      }
    },
  };
});

/** Save settings and the board (as a compact code) whenever they change. */
export function persist(state: LabState) {
  try {
    const { algorithm, diagonal, speed, tool, size, theme, grid } = state;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ algorithm, diagonal, speed, tool, size, theme, grid: encodeGrid(grid) }));
  } catch {
    /* storage blocked: keep working in memory */
  }
}

export const TOOL_VALUE: Record<Tool, Cell> = { wall: WALL, weight: WEIGHT, erase: EMPTY };
