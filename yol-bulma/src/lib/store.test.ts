import { beforeEach, describe, expect, it } from 'vitest';
import { createGrid, SIZES, WALL } from './grid';
import { encodeGrid } from './share';
import { freshState, persist, STORAGE_KEY, totalFrames, useLab } from './store';

const s = () => useLab.getState();

describe('lab store', () => {
  beforeEach(() => {
    localStorage.clear();
    useLab.setState(freshState());
  });

  it('runs, animates frame by frame and finishes', () => {
    s().run();
    expect(s().status).toBe('running');
    expect(s().frame).toBe(0);
    s().tick(5);
    expect(s().frame).toBe(5);
    s().tick(100000);
    expect(s().status).toBe('done');
    expect(s().frame).toBe(totalFrames(s().result));
    expect(s().result!.found).toBe(true);
  });

  it('pauses, steps one cell at a time and resumes', () => {
    s().run();
    s().pause();
    expect(s().status).toBe('paused');
    s().step();
    s().step();
    expect(s().frame).toBe(2);
    s().resume();
    expect(s().status).toBe('running');
  });

  it('step from idle starts a paused run', () => {
    s().step();
    expect(s().status).toBe('paused');
    expect(s().frame).toBe(1);
  });

  it('updates a finished result live when the board changes', () => {
    s().skip();
    const before = s().result!;
    const onPath = before.path[3]!;
    s().paint(onPath, WALL);
    expect(s().status).toBe('done');
    expect(s().result).not.toBe(before);
    expect(s().result!.path).not.toContain(onPath);
  });

  it('drops an unfinished run when the board changes', () => {
    s().run();
    s().paint(0, WALL);
    expect(s().status).toBe('idle');
    expect(s().result).toBeNull();
  });

  it('re-runs a finished search when the algorithm changes', () => {
    s().skip();
    s().set('algorithm', 'dijkstra');
    expect(s().result!.algorithm).toBe('dijkstra');
    expect(s().status).toBe('done');
  });

  it('changes size and keeps start and goal inside the board', () => {
    s().setSize('small');
    expect(s().grid.rows).toBe(SIZES.small.rows);
    expect(s().grid.start).toBeLessThan(s().grid.cells.length);
    expect(s().grid.goal).toBeLessThan(s().grid.cells.length);
    expect(s().grid.start).not.toBe(s().grid.goal);
  });

  it('maze and random boards reset the run and keep a solvable maze', () => {
    s().skip();
    s().maze(1);
    expect(s().result).toBeNull();
    s().skip();
    expect(s().result!.found).toBe(true);
  });

  it('compares all algorithms', () => {
    s().compare();
    expect(s().comparison).toHaveLength(4);
  });

  it('saves settings and the board and loads them back', () => {
    s().set('algorithm', 'bfs');
    s().set('theme', 'dark');
    s().paint(0, WALL);
    persist(s());
    const loaded = freshState();
    expect(loaded.algorithm).toBe('bfs');
    expect(loaded.theme).toBe('dark');
    expect(loaded.grid.cells[0]).toBe(WALL);
  });

  it('ignores broken or invalid saved data', () => {
    localStorage.setItem(STORAGE_KEY, '{not json');
    expect(freshState().algorithm).toBe('astar');
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ algorithm: 'teleport', speed: 'warp', grid: 'nope' }));
    const st = freshState();
    expect(st.algorithm).toBe('astar');
    expect(st.speed).toBe('normal');
    expect(st.grid.rows).toBe(SIZES[st.size].rows);
  });

  it('opens a board from a share link', () => {
    const g = createGrid(15, 25);
    g.cells[3] = WALL;
    history.replaceState(null, '', `#grid=${encodeGrid(g)}`);
    const st = freshState();
    history.replaceState(null, '', location.pathname);
    expect(st.loadedFromLink).toBe(true);
    expect(st.size).toBe('small');
    expect(st.grid.cells[3]).toBe(WALL);
  });
});
