import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

beforeEach(() => {
  history.replaceState(null, '', '/');
});

const caption = () => screen.getByTestId('caption').textContent;
const stepLabel = () => (screen.getByRole('slider', { name: 'Step' }) as HTMLInputElement).value;

describe('Step-through mode', () => {
  it('steps forward and back with buttons and keys, updating caption, pseudocode and counters', async () => {
    history.replaceState(null, '', '/#mode=single&algo=bubble&values=3,1,2');
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Bubble sort' })).toBeInTheDocument();
    expect(caption()).toMatch(/Ready/);

    await user.click(screen.getByRole('button', { name: 'Step forward' }));
    expect(caption()).toBe('Compare 3 with 1');
    expect(screen.getByText('if a[i] > a[i+1]').closest('li')).toHaveAttribute('aria-current', 'step');

    await user.keyboard('{ArrowRight}');
    expect(caption()).toMatch(/^Swap 3 and 1/);
    const counters = screen.getByRole('region', { name: 'Counters' });
    expect(within(counters).getByText('Swaps').nextSibling).toHaveTextContent('1');

    await user.keyboard('{ArrowLeft}');
    expect(caption()).toBe('Compare 3 with 1');

    await user.keyboard('{End}');
    expect(caption()).toBe('Sorted!');
    expect(screen.getByRole('button', { name: /Replay/ })).toBeInTheDocument();
  });

  it('plays to the end on its own and can be paused', () => {
    vi.useFakeTimers();
    history.replaceState(null, '', '/#mode=single&algo=insertion&values=4,3,2,1&speed=1000');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Play/ }));
    expect(screen.getByRole('button', { name: /Pause/ })).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(2000));
    expect(caption()).toBe('Sorted!');
    expect(screen.getByRole('button', { name: /Replay/ })).toBeInTheDocument();
  });

  it('switching algorithm resets playback and updates the URL', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(stepLabel()).toBe('2');
    await user.selectOptions(screen.getByLabelText('Algorithm'), 'heap');
    expect(screen.getByRole('heading', { name: 'Heap sort' })).toBeInTheDocument();
    expect(stepLabel()).toBe('0');
    expect(location.hash).toContain('algo=heap');
    expect(screen.getByRole('region', { name: 'About Heap sort' })).toHaveTextContent('O(n log n)');
  });
});

describe('Custom input', () => {
  it('shows a validation error, then uses valid numbers', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.selectOptions(screen.getByLabelText('Data'), 'custom');
    const box = screen.getByLabelText(/Your numbers/);
    await user.clear(box);
    await user.type(box, '9, banana, 4');
    await user.click(screen.getByRole('button', { name: 'Use' }));
    expect(screen.getByRole('alert')).toHaveTextContent('"banana" is not a whole number.');
    expect(box).toHaveAttribute('aria-invalid', 'true');

    await user.clear(box);
    await user.type(box, '9 4 7');
    await user.click(screen.getByRole('button', { name: 'Use' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText(/3 items/)).toBeInTheDocument();
    expect(location.hash).toContain('values=9%2C4%2C7');
  });
});

describe('Race mode', () => {
  it('runs the chosen algorithms on one clock and ranks them', async () => {
    history.replaceState(null, '', '/#mode=race&race=bubble,merge,quick&data=reversed&n=10&seed=1');
    const user = userEvent.setup();
    render(<App />);
    const lanes = within(screen.getByRole('list', { name: 'Race lanes' })).getAllByRole('listitem');
    expect(lanes.map((l) => within(l).getByRole('heading').textContent)).toEqual(['Bubble sort', 'Merge sort', 'Quick sort']);
    expect(screen.queryByRole('region', { name: 'Results' })).not.toBeInTheDocument();

    await user.keyboard('{End}');
    const results = screen.getByRole('region', { name: 'Results' });
    const rows = within(results).getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent('Merge sort');
    expect(rows.at(-1)).toHaveTextContent('Bubble sort');
    expect(within(lanes[1]!).getByText(/^#1 ·/)).toBeInTheDocument();
  });

  it('keeps at least two racers selected', async () => {
    history.replaceState(null, '', '/#mode=race&race=merge,quick');
    const user = userEvent.setup();
    render(<App />);
    const merge = screen.getByRole('checkbox', { name: 'Merge' });
    expect(merge).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: 'Heap' }));
    expect(merge).toBeEnabled();
    expect(within(screen.getByRole('list', { name: 'Race lanes' })).getAllByRole('listitem')).toHaveLength(3);
  });
});

describe('App shell', () => {
  it('remembers settings and theme across visits', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    await user.click(screen.getByRole('tab', { name: 'Race' }));
    await user.click(screen.getByRole('button', { name: /Switch to (dark|light) theme/ }));
    const dark = document.documentElement.classList.contains('dark');
    unmount();
    history.replaceState(null, '', '/');
    render(<App />);
    expect(screen.getByRole('tab', { name: 'Race' })).toHaveAttribute('aria-selected', 'true');
    expect(document.documentElement.classList.contains('dark')).toBe(dark);
  });

  it('N makes a new random array', async () => {
    const user = userEvent.setup();
    render(<App />);
    const before = location.hash;
    await user.keyboard('n');
    expect(location.hash).not.toBe(before);
    expect(location.hash).toMatch(/seed=\d+/);
  });
});
