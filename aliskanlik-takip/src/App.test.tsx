import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { STORAGE_KEY, useHabits } from './store';

// Saturday, 12 December 2026, 10:00 local time.
const NOW = new Date(2026, 11, 12, 10, 0);

function setup() {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  const user = userEvent.setup();
  render(<App />);
  return user;
}

async function addHabit(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('button', { name: /new habit/i }));
  await user.type(screen.getByLabelText('Name'), name);
  await user.click(screen.getByRole('button', { name: 'Add habit' }));
}

describe('App', () => {
  beforeEach(() => useHabits.setState({ habits: [], removed: null }));

  it('shows an empty state and can load sample data', async () => {
    const user = setup();
    expect(screen.getByRole('heading', { name: 'No habits yet' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try sample data' }));
    expect(screen.getByRole('heading', { name: 'Your habits' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(4);
    expect(screen.getByRole('group', { name: /all habits calendar/i })).toBeInTheDocument();
  });

  it('validates the form and adds a habit', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Add your first habit' }));
    const dialog = screen.getByRole('dialog', { name: 'New habit' });
    await user.click(within(dialog).getByRole('button', { name: 'Add habit' }));
    expect(within(dialog).getByText('Give the habit a name.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Name')).toHaveFocus();

    await user.type(within(dialog).getByLabelText('Name'), 'Meditate');
    // Clear every day: the form should refuse an empty schedule.
    await user.click(within(dialog).getByRole('button', { name: 'Every day' }));
    for (const d of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']) await user.click(within(dialog).getByLabelText(d));
    await user.click(within(dialog).getByRole('button', { name: 'Add habit' }));
    expect(within(dialog).getByText('Pick at least one day.')).toBeInTheDocument();

    await user.click(within(dialog).getByLabelText('Sat'));
    await user.click(within(dialog).getByRole('button', { name: 'Add habit' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Meditate' })).toBeInTheDocument();
    expect(screen.getByText('Sat')).toBeInTheDocument();
  });

  it('ticks today, updates progress and the streak, and persists', async () => {
    const user = setup();
    await addHabit(user, 'Read');
    const check = screen.getByRole('checkbox', { name: /read/i });
    expect(check).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText('1 left')).toBeInTheDocument();

    await user.click(check);
    expect(check).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('All done for today 🎉')).toBeInTheDocument();

    // Fill in yesterday from the week strip.
    await user.click(screen.getByRole('button', { name: 'Read, Friday, December 11, 2026' }));
    const id = useHabits.getState().habits[0]!.id;
    expect(screen.getByTestId(`streak-${id}`)).toHaveTextContent('2');
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).state.habits[0].done).toEqual(['2026-12-11', '2026-12-12']);
  });

  it('edits, archives and restores a habit', async () => {
    const user = setup();
    await addHabit(user, 'Run');
    await user.click(screen.getByRole('button', { name: 'Edit Run' }));
    const name = screen.getByLabelText('Name');
    await user.clear(name);
    await user.type(name, 'Run 5k');
    await user.click(screen.getByRole('button', { name: 'Weekdays' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByRole('button', { name: 'Run 5k' })).toBeInTheDocument();
    expect(screen.getByText('Weekdays')).toBeInTheDocument();
    // Saturday is a day off now.
    expect(screen.getByText('Nothing planned today. Enjoy the day off.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Archive Run 5k' }));
    expect(screen.getByText(/all habits are archived/i)).toBeInTheDocument();
    await user.click(screen.getByLabelText(/show archived/i));
    await user.click(screen.getByRole('button', { name: 'Restore Run 5k' }));
    expect(screen.queryByLabelText(/show archived/i)).not.toBeInTheDocument();
  });

  it('deletes with undo', async () => {
    const user = setup();
    await addHabit(user, 'Stretch');
    await user.click(screen.getByRole('button', { name: 'Delete Stretch' }));
    expect(screen.getByRole('heading', { name: 'No habits yet' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('button', { name: 'Stretch' })).toBeInTheDocument();
  });

  it('closes the form with Escape and opens it with N', async () => {
    const user = setup();
    await user.keyboard('n');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('lets a single habit be edited from the heatmap with the keyboard', async () => {
    const user = setup();
    await addHabit(user, 'Write');
    await user.selectOptions(screen.getByLabelText('Heatmap habit'), 'Write');
    const map = screen.getByRole('group', { name: /write calendar/i });
    const todayCell = within(map).getByRole('button', { name: /December 12, 2026/ });
    expect(todayCell).toHaveAttribute('tabindex', '0');
    act(() => todayCell.focus());
    await user.keyboard('{ArrowUp}');
    const yesterday = within(map).getByRole('button', { name: /December 11, 2026/ });
    expect(yesterday).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(yesterday).toHaveAttribute('aria-pressed', 'true');
    expect(useHabits.getState().habits[0]!.done).toEqual(['2026-12-11']);
    await user.keyboard('{ArrowLeft}');
    expect(within(map).getByRole('button', { name: /December 4, 2026/ })).toHaveFocus();
  });

  it('imports a backup and reports bad files', async () => {
    const user = setup();
    const input = screen.getByLabelText('Import backup file');
    await user.upload(input, new File(['{nope'], 'bad.json', { type: 'application/json' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Import failed: This file is not valid JSON.');

    const backup = {
      app: 'steady',
      version: 1,
      habits: [{ id: 'x', name: 'Journal', days: [0, 1, 2, 3, 4, 5, 6], createdAt: '2026-12-01', done: ['2026-12-10', '2026-12-11'] }],
    };
    await user.upload(input, new File([JSON.stringify(backup)], 'ok.json', { type: 'application/json' }));
    expect(await screen.findByText('Imported 1 habit.')).toBeInTheDocument();
    expect(screen.getByTestId('streak-x')).toHaveTextContent('2');
  });

  it('exports a backup file', async () => {
    const user = setup();
    await addHabit(user, 'Read');
    const create = vi.fn(() => 'blob:x');
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await user.click(screen.getByRole('button', { name: 'Export' }));
    expect(create).toHaveBeenCalledOnce();
    expect(click).toHaveBeenCalledOnce();
    expect(screen.getByText('Exported 1 habit.')).toBeInTheDocument();
  });

  it('toggles the theme', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: /switch to dark theme/i }));
    expect(document.documentElement).toHaveClass('dark');
    expect(localStorage.getItem('steady:theme')).toBe('dark');
  });
});
