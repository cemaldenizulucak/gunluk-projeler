import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { sweep, type Cell, type SweepJob } from './engine/sweep';
import { start } from './state/schema';
import { createAppStore } from './state/store';

// jsdom has no workers. The same calculation runs on the page here.
vi.mock('./engine/runner', () => ({
  runSweep(job: SweepJob, onCells: (cells: Cell[], done: boolean) => void) {
    onCells([...sweep(job)], true);
    return () => undefined;
  },
}));

function open(hash = '') {
  const { work, note } = start(hash);
  const store = createAppStore(work, note);
  const view = render(<App store={store} />);
  return { store, user: userEvent.setup(), ...view };
}
const headline = () => within(screen.getByRole('region', { name: 'Figures' })).getByText(/^[+−]?[\d,.]+%$/, { selector: 'p' }).textContent;

it('tests the first strategy at once and updates when a number changes', async () => {
  const { user, store } = open();
  const before = headline();
  const field = screen.getByLabelText('Entry rule 1, second value: bars');
  await user.clear(field);
  await user.type(field, '55');
  expect(headline()).toBe(before);
  await user.tab();
  expect(headline()).not.toBe(before);
  expect(store.getState().setup.entry.rules[0]!.right.args).toEqual([55]);

  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(headline()).toBe(before);
});

it('keeps the old number when the new one makes no sense, and stays inside the limits', async () => {
  const { user, store } = open();
  const length = () => store.getState().setup.entry.rules[0]!.right.args[0];
  const field = screen.getByLabelText('Entry rule 1, second value: bars');
  await user.clear(field);
  await user.type(field, 'abc');
  expect(field).toBeInvalid();
  await user.tab();
  expect(length()).toBe(20);
  await user.clear(field);
  await user.type(field, '9999{Enter}');
  expect(length()).toBe(500);
});

it('replaces the other side when a rule moves to another scale', async () => {
  const { user, store } = open();
  await user.selectOptions(screen.getByLabelText('Entry rule 1, first value'), 'RSI');
  expect(store.getState().setup.entry.rules[0]).toMatchObject({ left: { kind: 'rsi' }, right: { kind: 'number', args: [50] } });
  expect(within(screen.getByLabelText('Entry rule 1, second value')).queryByText('Simple average')).toBeNull();
});

it('explains an empty result when there are no rules', async () => {
  const { user } = open();
  await user.click(screen.getByRole('button', { name: 'Remove entry rule 1' }));
  expect(screen.getByText(/there was no trade/)).toBeInTheDocument();
  await user.click(screen.getAllByRole('button', { name: 'Add rule' })[0]!);
  expect(screen.getByRole('table')).toBeInTheDocument();
});

it('tunes on the first part, checks on the last part and applies a setting', async () => {
  const { user, store } = open();
  await user.click(screen.getByRole('button', { name: 'Tune' }));
  await user.click(screen.getByRole('button', { name: /^Test \d+ settings$/ }));
  const findings = screen.getByRole('region', { name: 'Findings' });
  expect(findings).toHaveTextContent(/Best return on the first 70%: .+ On the last 30% it had .+ place \d+ of \d+/);

  const [first] = screen.getAllByRole('grid');
  act(() => first!.focus());
  await user.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}');
  expect(within(first!).getAllByRole('gridcell', { selected: true })).toHaveLength(1);
  const before = store.getState().setup;
  await user.click(screen.getByRole('button', { name: 'Use this setting' }));
  expect(store.getState().setup).not.toEqual(before);
  expect(findings).not.toHaveTextContent('Run it again');

  act(() => store.getState().edit((s) => { s.fee = 1; }));
  expect(findings).toHaveTextContent('Run it again');
});

it('keeps the current prices when loading fails and offers another try', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
  const { user, store } = open();
  await user.selectOptions(screen.getByLabelText('Prices'), 'ETH');
  expect(await screen.findByRole('alert')).toHaveTextContent('can’t be reached');
  expect(store.getState().source.type).toBe('sample');
  expect(screen.getByLabelText('Prices')).toHaveValue('sample');
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('opens a CSV file, or says which line is wrong', async () => {
  const { user } = open();
  const input = screen.getByLabelText('CSV file');
  await user.upload(input, new File(['date,open,high,low,close\n2024-01-01,5,4,1,2'], 'bad.csv'));
  expect(await screen.findByRole('alert')).toHaveTextContent('bad.csv was not opened. Line 2');
  const day = (i: number) => new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10);
  await user.upload(input, new File([`date,open,high,low,close\n${Array.from({ length: 80 }, (_, i) => `${day(i)},${i + 1},${i + 2},${i + 1},${i + 2}`).join('\n')}`], 'mine.csv'));
  expect(await screen.findByText(/^80 bars, 1 Jan 2024/)).toBeInTheDocument();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('remembers the strategy and moves through the chart with the keyboard', async () => {
  const first = open();
  await first.user.click(screen.getByRole('button', { name: 'Short: sell first' }));
  first.unmount();
  const { user } = open();
  expect(screen.getByRole('button', { name: 'Short: sell first' })).toHaveAttribute('aria-pressed', 'true');
  const chart = screen.getByRole('slider');
  act(() => chart.focus());
  await user.keyboard('{Home}{ArrowRight}');
  expect(chart).toHaveAttribute('aria-valuenow', '2');
  expect(chart.getAttribute('aria-valuetext')).toMatch(/^2 Jan 2022, close/);
});
