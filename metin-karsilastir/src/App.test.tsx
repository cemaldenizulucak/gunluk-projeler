import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import App from './App';
import { toDoc } from './engine/text';
import { load, save } from './state/storage';
import { createAppStore } from './state/store';

const MOVED = 'This whole sentence only moves to another place.';
const OLD = [MOVED, 'one', 'two', 'three', 'Pay in 30 days.', 'four'].join('\n');
const NEW = ['one', 'two', 'three', 'Pay in 14 days.', 'four', MOVED].join('\n');

async function open(before = OLD, after = NEW) {
  const store = createAppStore({
    old: toDoc('a.txt', before), new: toDoc('b.txt', after),
    options: { ignoreSpaces: false, ignoreCase: false }, choices: {},
  });
  render(<App store={store} />);
  const user = userEvent.setup();
  if (before + after !== '') await screen.findByText(/\d+ changes?$/);
  return { store, user };
}
const change = (n: number) => screen.getByRole('group', { name: new RegExp(`^Change ${n} of`) });
const pick = (n: number, name: string) => within(change(n)).getByRole('button', { name });
async function result(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Result' }));
  return (screen.getByLabelText('Merged result') as HTMLTextAreaElement).value;
}

describe('comparing', () => {
  it('shows changed words and moved lines', async () => {
    await open();
    expect(screen.getByText('3 changes')).toBeInTheDocument();
    expect(screen.getByText('30').tagName).toBe('MARK');
    expect(screen.getByText('14').tagName).toBe('MARK');
    expect(screen.getByText('1 line moved to line 6')).toBeInTheDocument();
    expect(screen.getByText('↗ 1 moved')).toBeInTheDocument();
  });

  it('says so when the texts are equal, or equal with the chosen settings', async () => {
    const { user } = await open('a b', 'a  b');
    await user.click(screen.getByLabelText('Ignore spaces'));
    expect(await screen.findByText('No differences with these settings')).toBeInTheDocument();
  });

  it('names line endings as the only difference', async () => {
    await open('a\nb', 'a\r\nb');
    expect(screen.getByText(/Only the line endings differ: the old text uses LF, the new one CRLF/)).toBeInTheDocument();
  });

  it('starts from empty texts and compares what is typed', async () => {
    const { user } = await open('', '');
    await user.click(screen.getByRole('button', { name: 'Add texts' }));
    await user.type(screen.getByRole('textbox', { name: 'Old text' }), 'red');
    await user.type(screen.getByRole('textbox', { name: 'New text' }), 'blue');
    await user.click(screen.getAllByRole('button', { name: 'Compare' }).at(-1)!);
    expect(await screen.findByText('Line 1 changed')).toBeInTheDocument();
  });

  it('opens a fold and switches to one column', async () => {
    const lines = Array.from({ length: 20 }, (_, i) => `line ${i}`);
    const { user } = await open(lines.join('\n'), [...lines, 'last'].join('\n'));
    expect(screen.queryByText('line 5')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'One column' }));
    await user.click(screen.getByRole('button', { name: 'Show 17 unchanged lines' }));
    expect(screen.getAllByText('line 5')).toHaveLength(1);
  });
});

describe('merging', () => {
  it('builds the result from the choices, with undo and redo', async () => {
    const { user } = await open();
    await user.click(pick(2, 'Old'));
    expect(pick(2, 'Old')).toHaveAttribute('aria-pressed', 'true');
    await user.keyboard('{Control>}z{/Control}');
    expect(pick(2, 'Old')).toHaveAttribute('aria-pressed', 'false');
    await user.keyboard('{Control>}y{/Control}');
    expect(await result(user)).toBe(NEW.replace('14', '30'));
    expect(screen.getByText(/2 changes not decided yet/)).toBeInTheDocument();
  });

  it('gives back the old text when everything old is kept', async () => {
    const { user } = await open();
    await user.click(screen.getByRole('button', { name: 'All old' }));
    expect(await result(user)).toBe(OLD);
  });

  it('warns about a doubled moved block and repairs it', async () => {
    const { user } = await open();
    await user.click(pick(1, 'Old'));
    expect(screen.getAllByText(/moved block is in the result twice/)).toHaveLength(2);
    await user.click(within(change(1)).getByRole('button', { name: 'Keep old there' }));
    expect(screen.queryByText(/twice/)).not.toBeInTheDocument();
    expect((await result(user)).split(MOVED)).toHaveLength(2);
  });

  it('repairs a moved block that is kept with Both', async () => {
    const { user } = await open();
    await user.click(pick(1, 'Both'));
    await user.click(within(change(1)).getByRole('button', { name: 'Keep old there' }));
    expect((await result(user)).split(MOVED)).toHaveLength(2);
  });

  it('works with the keyboard alone', async () => {
    const { user } = await open();
    await user.keyboard('jj1');
    expect(screen.getByText('Change 2 of 3', { selector: 'span' })).toBeInTheDocument();
    expect(pick(2, 'Old')).toHaveAttribute('aria-pressed', 'true');
    await user.keyboard('0k3');
    expect(pick(2, 'Old')).toHaveAttribute('aria-pressed', 'false');
    expect(pick(1, 'Both')).toHaveAttribute('aria-pressed', 'true');
  });

  it('drops the choices when a text changes, but keeps them when only its name does', async () => {
    const { store, user } = await open();
    await user.click(pick(1, 'New'));
    await user.click(screen.getByRole('button', { name: 'Texts' }));
    await user.type(screen.getByLabelText('Name of the old text'), 'x');
    expect(Object.keys(store.getState().choices)).toHaveLength(1);
    await user.type(screen.getByRole('textbox', { name: 'Old text' }), 'x');
    expect(store.getState().choices).toEqual({});
  });
});

describe('files and storage', () => {
  it('opens a file and refuses a binary one', async () => {
    const { store, user } = await open();
    await user.click(screen.getByRole('button', { name: 'Texts' }));
    const input = screen.getByLabelText('File for the old text');
    fireEvent.change(input, { target: { files: [new File(['hello\r\n'], 'hi.txt')] } });
    await vi.waitFor(() => expect(store.getState().old).toEqual({ name: 'hi.txt', text: 'hello\n', eol: 'CRLF' }));
    fireEvent.change(input, { target: { files: [new File([new Uint8Array([1, 0, 2])], 'x.png')] } });
    expect(await screen.findByText('x.png is not a text file.')).toBeInTheDocument();
    expect(store.getState().old.name).toBe('hi.txt');
  });

  it('restores saved work and ignores damaged data', () => {
    const work = {
      old: toDoc('a', '1'), new: toDoc('b', '2'),
      options: { ignoreSpaces: true, ignoreCase: false }, choices: { '0-1:0-1': 'both' as const },
    };
    expect(save(work)).toBe(true);
    expect(load()).toEqual(work);
    expect(save({ ...work, old: toDoc('a', 'x'.repeat(2_000_001)) })).toBe(false);
    expect(load()).toBeNull();
    localStorage.setItem('counterpart:work', '{"old":1}');
    expect(load()).toBeNull();
  });
});
