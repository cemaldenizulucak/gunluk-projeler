import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { mulberry32 } from './lib/generate';
import { STORAGE_KEY } from './lib/storage';

const hexInputs = () => screen.getAllByLabelText(/Hex value of colour/) as HTMLInputElement[];
const values = () => hexInputs().map((i) => i.value);
const setup = () => {
  const user = userEvent.setup();
  render(<App random={mulberry32(1)} />);
  return user;
};

beforeEach(() => {
  history.replaceState(null, '', '/');
});

describe('PaletteLab', () => {
  it('starts with the default palette and puts it in the URL', () => {
    setup();
    expect(values()).toEqual(['264653', '2A9D8F', 'E9C46A', 'F4A261', 'E76F51']);
    expect(window.location.hash).toBe('#264653-2a9d8f-e9c46a-f4a261-e76f51');
  });

  it('generates with Space but keeps locked colours', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Lock colour 2' }));
    expect(screen.getByRole('button', { name: 'Unlock colour 2' })).toHaveAttribute('aria-pressed', 'true');
    const before = values();
    (document.activeElement as HTMLElement).blur(); // Space on a focused button would press it instead
    await user.keyboard(' ');
    const after = values();
    expect(after[1]).toBe(before[1]);
    expect(after.filter((v, i) => v !== before[i]).length).toBeGreaterThanOrEqual(3);
  });

  it('locks with number keys and refuses to generate when everything is locked', async () => {
    const user = setup();
    await user.keyboard('12345');
    const before = values();
    await user.click(screen.getByRole('button', { name: /Generate/ }));
    expect(values()).toEqual(before);
    expect(screen.getByRole('status')).toHaveTextContent('All colours are locked');
  });

  it('undoes and redoes with buttons and shortcuts', async () => {
    const user = setup();
    const first = values();
    await user.click(screen.getByRole('button', { name: /Generate/ }));
    const second = values();
    await user.keyboard('{Control>}z{/Control}');
    expect(values()).toEqual(first);
    await user.click(screen.getByRole('button', { name: 'Redo' }));
    expect(values()).toEqual(second);
  });

  it('edits a hex value and rejects invalid input', async () => {
    const user = setup();
    const input = hexInputs()[0]!;
    await user.clear(input);
    await user.type(input, 'zz');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Use 3 or 6 hex digits')).toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(values()[0]).toBe('264653');
    const fresh = hexInputs()[0]!;
    await user.clear(fresh);
    await user.type(fresh, 'abc{Enter}');
    expect(values()[0]).toBe('AABBCC');
  });

  it('adds, moves and removes colours', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Add colour' }));
    expect(hexInputs()).toHaveLength(6);
    await user.click(screen.getByRole('button', { name: 'Move colour 1 right' }));
    expect(values().slice(0, 2)).toEqual(['2A9D8F', '264653']);
    await user.click(screen.getByRole('button', { name: 'Remove colour 1' }));
    expect(hexInputs()).toHaveLength(5);
  });

  it('shows WCAG contrast for every pair', () => {
    setup();
    const cell = screen.getByRole('button', { name: /^#ffffff text on #264653: \d+\.\d\d to 1, AAA$/ });
    fireEvent.click(cell);
    expect(screen.getByTestId('contrast-preview')).toHaveTextContent('White on');
    fireEvent.click(screen.getByLabelText('Hide failing pairs'));
    expect(screen.queryByRole('button', { name: /#e9c46a text on #f4a261/ })).not.toBeInTheDocument();
  });

  it('copies the CSS export to the clipboard', async () => {
    const user = setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await user.click(screen.getByRole('button', { name: /Copy CSS variables/ }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('--color-'));
    expect(await screen.findByText('CSS variables copied')).toBeInTheDocument();
  });

  it('selects the code when the clipboard is blocked', async () => {
    const user = setup();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) }, configurable: true });
    await user.click(screen.getByRole('radio', { name: 'JSON' }));
    await user.click(screen.getByRole('button', { name: /Copy JSON/ }));
    expect(await screen.findByText(/Copy was blocked/)).toBeInTheDocument();
    expect(screen.getByLabelText('JSON code')).toHaveFocus();
  });

  it('saves palettes that survive a reload, and loads them back', async () => {
    const user = setup();
    await user.type(screen.getByLabelText('Palette name'), 'Coast{Enter}');
    expect(screen.getByRole('button', { name: 'Load Coast' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Generate/ }));
    await user.click(screen.getByRole('button', { name: 'Load Coast' }));
    expect(values()[0]).toBe('264653');
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).saved[0].name).toBe('Coast');
  });

  it('opens a palette from a shared link', () => {
    history.replaceState(null, '', '/#000000-ffffff-ff0000');
    render(<App />);
    expect(values()).toEqual(['000000', 'FFFFFF', 'FF0000']);
    expect(screen.getByRole('status')).toHaveTextContent('Palette loaded from the shared link');
  });

  it('recovers from corrupt saved data', () => {
    localStorage.setItem(STORAGE_KEY, '{broken');
    render(<App />);
    expect(hexInputs()).toHaveLength(5);
    expect(screen.getByRole('status')).toHaveTextContent('Saved data was damaged');
  });

  it('simulates colour blindness without changing the hex values', async () => {
    const user = setup();
    await user.selectOptions(screen.getByLabelText('Preview as'), 'achromatopsia');
    const list = screen.getByRole('list', { name: 'Palette' });
    const first = within(list).getAllByRole('listitem')[2]!;
    expect(first.style.backgroundColor).toMatch(/rgb\((\d+), \1, \1\)/);
    expect(values()[2]).toBe('E9C46A');
    expect(screen.getByText(/Showing a simulation/)).toBeInTheDocument();
  });

  it('picks a shade from the detail panel', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Show details for colour 3' }));
    expect(screen.getByRole('heading', { name: /Colour 3:/ })).toBeInTheDocument();
    const shades = within(screen.getByRole('group', { name: 'Shades' })).getAllByRole('button');
    await user.click(shades[8]!);
    expect(values()[2]).not.toBe('E9C46A');
  });

  it('toggles the theme', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: /Switch to (dark|light) theme/ }));
    act(() => {});
    expect(localStorage.getItem('palettelab:theme')).toMatch(/dark|light/);
  });
});
