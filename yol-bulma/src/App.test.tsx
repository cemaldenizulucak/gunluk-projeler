import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { createGrid, WALL } from './lib/grid';
import { freshState, useLab } from './lib/store';

describe('Pathfinder Lab', () => {
  beforeEach(() => {
    localStorage.clear();
    useLab.setState(freshState());
  });

  it('starts with a hint, then visualizes and reports the path', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByText(/press Visualize/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Visualize' }));
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Finish' }));
    expect(screen.getByText(/Path found: \d+ steps/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run again' })).toBeInTheDocument();
  });

  it('animates with requestAnimationFrame until done', async () => {
    vi.useFakeTimers();
    try {
      render(<App />);
      fireEvent.click(screen.getByRole('button', { name: 'Visualize' }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000);
      });
      expect(useLab.getState().status).toBe('done');
      expect(screen.getByText(/Path found/)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows an error state when the goal is walled off', async () => {
    const g = createGrid(15, 25);
    const r = Math.floor(g.goal / 25);
    const c = g.goal % 25;
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) g.cells[(r + dr) * 25 + c + dc] = WALL;
    useLab.getState().setGrid(g);
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Finish' }));
    expect(screen.getByText(/No path: the goal is walled off/)).toBeInTheDocument();
  });

  it('edits the board with the keyboard', async () => {
    const user = userEvent.setup();
    render(<App />);
    const board = screen.getByRole('application');
    board.focus();
    const { start, cols } = useLab.getState().grid;
    await user.keyboard('{ArrowUp}{ArrowUp} ');
    expect(useLab.getState().grid.cells[start - 2 * cols]).toBe(WALL);
    expect(screen.getByText(/Row \d+, column \d+: wall/)).toBeInTheDocument();
    await user.keyboard('{ArrowRight}s');
    expect(useLab.getState().grid.start).toBe(start - 2 * cols + 1);
    await user.keyboard('{ArrowLeft} '); // space on a wall erases it
    expect(useLab.getState().grid.cells[start - 2 * cols]).toBe(0);
  });

  it('draws walls by dragging and moves the start by dragging it', () => {
    render(<App />);
    const canvas = screen.getByTestId('board');
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) });
    const cell = parseFloat(canvas.style.width) / useLab.getState().grid.cols;
    const at = (r: number, c: number) => ({ clientX: c * cell + 1, clientY: r * cell + 1, pointerId: 1 });

    fireEvent.pointerDown(canvas, at(0, 0));
    fireEvent.pointerMove(canvas, at(0, 4)); // fast stroke: cells 1-3 are filled in too
    fireEvent.pointerUp(canvas);
    const cells = useLab.getState().grid.cells;
    expect([0, 1, 2, 3, 4].map((c) => cells[c])).toEqual([WALL, WALL, WALL, WALL, WALL]);

    const { start, cols } = useLab.getState().grid;
    fireEvent.pointerDown(canvas, at(Math.floor(start / cols), start % cols));
    fireEvent.pointerMove(canvas, at(2, 2));
    fireEvent.pointerUp(canvas);
    expect(useLab.getState().grid.start).toBe(2 * cols + 2);
  });

  it('switches tools and algorithms with shortcuts and radios', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.keyboard('2');
    expect(screen.getByRole('radio', { name: /Heavy/ })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'BFS' }));
    expect(screen.getByText(/ignores weights/)).toBeInTheDocument();
    await user.keyboard('r');
    expect(useLab.getState().status).toBe('running');
    await user.keyboard('p');
    expect(useLab.getState().status).toBe('paused');
    await user.keyboard('c');
    expect(useLab.getState().result).toBeNull();
  });

  it('compares all algorithms in a table', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Generate maze' }));
    await user.click(screen.getByRole('button', { name: 'Compare' }));
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(5);
    expect(within(table).getAllByText('cheapest').length).toBeGreaterThanOrEqual(2);
  });

  it('toggles the dark theme and remembers it', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /dark theme/ }));
    expect(document.documentElement).toHaveClass('dark');
    expect(JSON.parse(localStorage.getItem('pathfinder-lab:v1')!).theme).toBe('dark');
  });

  it('copies a share link, or shows it when the clipboard is blocked', async () => {
    const user = userEvent.setup();
    render(<App />);
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    await user.click(screen.getByRole('button', { name: 'Share board' }));
    expect(write.mock.calls[0]![0]).toMatch(/#grid=v1\./);
    expect(screen.getByText(/Link copied/)).toBeInTheDocument();

    write.mockRejectedValue(new Error('blocked'));
    await user.click(screen.getByRole('button', { name: 'Share board' }));
    expect(screen.getByLabelText(/Copy this link/)).toHaveValue(write.mock.calls[0]![0]);
  });
});
