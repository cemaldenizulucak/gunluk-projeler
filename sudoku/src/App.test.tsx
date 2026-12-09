import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import App from './App';
import { STORAGE_KEY, emptyStats, serialize, startGame } from './lib/game';
import { generate } from './lib/generator';
import { gridToString } from './lib/sudoku';
import { PUZZLE, SOLUTION } from './test/fixtures';

/** Starts the app on the fixture puzzle (via a saved game) so tests know every digit. */
function renderWithFixture() {
  localStorage.setItem(STORAGE_KEY, serialize({ stats: emptyStats(), game: startGame({ puzzle: PUZZLE, solution: SOLUTION, level: 'easy', seed: 1 }) }));
  const user = userEvent.setup();
  render(<App />);
  return user;
}

const cell = (r: number, c: number) => screen.getByRole('button', { name: new RegExp(`^Row ${r}, column ${c},`) });

describe('Sudoku Studio', () => {
  it('shows a generated puzzle on first visit', () => {
    render(<App />);
    expect(screen.getByRole('grid', { name: 'Sudoku board' })).toBeInTheDocument();
    expect(screen.getAllByRole('gridcell')).toHaveLength(81);
    expect(screen.getAllByRole('button', { name: /, given$/ }).length).toBe(33);
    expect(window.location.hash).toMatch(/^#medium-\d+$/);
  });

  it('enters digits by click and keyboard, and marks a wrong digit', async () => {
    const user = renderWithFixture();
    await user.click(cell(1, 3));
    await user.keyboard('4');
    expect(cell(1, 3)).toHaveAccessibleName('Row 1, column 3, 4');
    await user.keyboard('{ArrowRight}2');
    expect(cell(1, 4)).toHaveAccessibleName('Row 1, column 4, 2, incorrect');
    expect(screen.getByLabelText('1 mistake')).toBeInTheDocument();
    await user.keyboard('{Backspace}');
    expect(cell(1, 4)).toHaveAccessibleName('Row 1, column 4, empty');
  });

  it('shows rule conflicts in red', async () => {
    const user = renderWithFixture();
    await user.click(cell(1, 3));
    await user.keyboard('5');
    expect(cell(1, 3)).toHaveAccessibleName(/conflict/);
    expect(cell(1, 1)).toHaveAccessibleName(/5, given, conflict/);
  });

  it('takes pencil notes with the number pad', async () => {
    const user = renderWithFixture();
    await user.click(cell(1, 3));
    await user.click(screen.getByRole('button', { name: 'Notes' }));
    await user.click(screen.getByRole('button', { name: /^Note 2/ }));
    await user.click(screen.getByRole('button', { name: /^Note 4/ }));
    expect(cell(1, 3)).toHaveAccessibleName('Row 1, column 3, empty, notes 2 4');
  });

  it('gives an explained hint', async () => {
    const user = renderWithFixture();
    await user.click(cell(5, 5));
    await user.click(screen.getByRole('button', { name: 'Hint' }));
    expect(cell(5, 5)).toHaveAccessibleName('Row 5, column 5, 5');
    expect(screen.getByRole('status')).toHaveTextContent('Only 5 fits at row 5, column 5');
  });

  it('undoes with Ctrl+Z and the toolbar', async () => {
    const user = renderWithFixture();
    await user.click(cell(1, 3));
    await user.keyboard('4');
    await user.keyboard('{Control>}z{/Control}');
    expect(cell(1, 3)).toHaveAccessibleName('Row 1, column 3, empty');
    await user.click(screen.getByRole('button', { name: 'Redo' }));
    expect(cell(1, 3)).toHaveAccessibleName('Row 1, column 3, 4');
  });

  it('solves the puzzle with the solver and can undo it', async () => {
    const user = renderWithFixture();
    await user.click(screen.getByRole('button', { name: 'Solve puzzle' }));
    expect(await screen.findByText(/Backtracking solved it/)).toBeInTheDocument();
    expect(cell(1, 3)).toHaveAccessibleName('Row 1, column 3, 4');
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(cell(1, 3)).toHaveAccessibleName('Row 1, column 3, empty');
  });

  it('celebrates a win and records the time', async () => {
    const almost = SOLUTION.map((v, i) => (i === 2 ? 0 : v));
    localStorage.setItem(STORAGE_KEY, serialize({ stats: emptyStats(), game: startGame({ puzzle: almost, solution: SOLUTION, level: 'easy', seed: 1 }) }));
    const user = userEvent.setup();
    render(<App />);
    await user.click(cell(1, 3));
    await user.keyboard('4');
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Solved! 🎉')).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Easy/ })).toHaveTextContent('1/1');
  });

  it('starts a new game at the chosen level', async () => {
    const user = renderWithFixture();
    await user.click(screen.getByRole('radio', { name: 'Hard' }));
    await user.click(screen.getByRole('button', { name: 'New hard game' }));
    await waitFor(() => expect(window.location.hash).toMatch(/^#hard-\d+$/));
    expect(screen.getAllByText('Hard').length).toBeGreaterThan(1);
  });

  it('opens a shared link to the exact same puzzle', () => {
    window.location.hash = '#expert-123456';
    render(<App />);
    const p = generate('expert', 123456);
    const givens = screen.getAllByRole('button', { name: /, given$/ });
    expect(givens).toHaveLength(p.puzzle.filter(Boolean).length);
  });

  it('pauses and hides the board', async () => {
    const user = renderWithFixture();
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    expect(screen.getByText('Paused')).toBeInTheDocument();
    expect(cell(1, 1)).toHaveAccessibleName('Row 1, column 1, hidden');
    await user.click(screen.getAllByRole('button', { name: 'Resume' })[0]!);
    expect(cell(1, 1)).toHaveAccessibleName('Row 1, column 1, 5, given');
  });

  it('ticks the timer while playing', async () => {
    vi.useFakeTimers();
    renderWithFixture();
    await act(async () => {
      vi.advanceTimersByTime(3100);
    });
    expect(screen.getByRole('timer')).toHaveTextContent('0:03');
    vi.useRealTimers();
  });

  it('lets you type in a puzzle, rejects a bad paste, and plays a valid one', async () => {
    const user = renderWithFixture();
    await user.click(screen.getByRole('button', { name: 'Enter a puzzle' }));
    expect(screen.getByRole('grid', { name: 'Puzzle editor' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('Or paste 81 characters'), '123');
    await user.click(screen.getByRole('button', { name: 'Load' }));
    expect(screen.getByText(/Paste 81 characters/)).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Or paste 81 characters'));
    await user.type(screen.getByLabelText('Or paste 81 characters'), gridToString(PUZZLE));
    await user.click(screen.getByRole('button', { name: 'Load' }));
    expect(screen.getByText('30')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Play this puzzle' }));
    expect(await screen.findByText(/Unique solution found/)).toBeInTheDocument();
    expect(screen.getByRole('grid', { name: 'Sudoku board' })).toBeInTheDocument();
    expect(screen.getByText('Custom')).toBeInTheDocument();
  });

  it('explains why a typed puzzle cannot be played', async () => {
    const user = renderWithFixture();
    await user.click(screen.getByRole('button', { name: 'Enter a puzzle' }));
    await user.click(cell(1, 1));
    await user.keyboard('5');
    await user.click(screen.getByRole('button', { name: 'Play this puzzle' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('More than one solution');
    await user.keyboard('{ArrowRight}5');
    await user.click(screen.getByRole('button', { name: 'Play this puzzle' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('repeat');
    await user.click(screen.getByRole('button', { name: 'Back to my game' }));
    expect(cell(1, 1)).toHaveAccessibleName('Row 1, column 1, 5, given');
  });

  it('survives corrupt saved data', () => {
    localStorage.setItem(STORAGE_KEY, '{broken');
    render(<App />);
    expect(screen.getByRole('grid', { name: 'Sudoku board' })).toBeInTheDocument();
  });

  it('toggles the theme', async () => {
    const user = userEvent.setup();
    render(<App />);
    const btn = screen.getByRole('button', { name: /Switch to (dark|light) theme/ });
    const wasDark = document.documentElement.classList.contains('dark');
    await user.click(btn);
    expect(document.documentElement.classList.contains('dark')).toBe(!wasDark);
  });
});
