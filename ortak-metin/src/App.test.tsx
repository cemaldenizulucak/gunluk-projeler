import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from './App';
import { GuestApp } from './GuestApp';
import { newGuest } from './net/guest';
import { Room } from './net/room';
import { memoryNetwork } from './test/memoryBus';

function open(kind: 'example' | 'empty') {
  const net = memoryNetwork();
  const room = new Room(net.openBus, localStorage);
  if (kind === 'empty') {
    room.start('empty');
    room.forgetPrevious();
  }
  render(<App room={room} />);
  const flush = () => act(net.flush);
  flush();
  const field = (name: string) => screen.getByRole<HTMLTextAreaElement>('textbox', { name: `Text of ${name}` });
  return { room, flush, field, openBus: net.openBus, user: userEvent.setup() };
}
const connection = () => within(screen.getByRole('region', { name: 'Connection' })).getByRole('status');

describe('App', () => {
  it('merges the example and lets you settle both places', async () => {
    const { user, flush, field } = open('example');
    expect(connection()).toHaveTextContent('Texts differ');
    await user.click(screen.getByRole('button', { name: 'Connect both' }));
    flush();
    expect(connection()).toHaveTextContent('Same text');
    expect(screen.getByRole('tab', { name: 'To check (2)' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Keep Ben’s' }));
    await user.click(screen.getByRole('button', { name: 'Delete it too' }));
    flush();
    expect(field('Ada').value).toContain('We leave on Saturday at 18:00');
    expect(field('Ada').value).not.toContain('family');
    expect(field('Ben').value).toBe(field('Ada').value);
    expect(screen.getByText('Nothing to check.')).toBeInTheDocument();
  });

  it('keeps offline typing to itself and counts it', async () => {
    const { user, flush, field } = open('empty');
    await user.type(field('Ada'), 'Hi');
    flush();
    expect(field('Ben')).toHaveValue('Hi');
    await user.click(screen.getByRole('switch', { name: 'Ben online' }));
    await user.type(field('Ben'), ' all');
    flush();
    expect(field('Ada')).toHaveValue('Hi');
    expect(connection()).toHaveTextContent('4 changes for Ada');
    await user.click(screen.getByRole('switch', { name: 'Ben online' }));
    flush();
    expect(field('Ada')).toHaveValue('Hi all');
  });

  it('keeps the caret beside its character when text arrives before it', async () => {
    const { user, flush, field } = open('empty');
    await user.type(field('Ada'), 'world');
    flush();
    await user.click(field('Ben'));
    await user.keyboard('{ArrowLeft}');
    fireEvent.select(field('Ben'));
    const before = field('Ben').selectionStart;
    act(() => fireEvent.change(field('Ada'), { target: { value: 'hello world', selectionStart: 6, selectionEnd: 6 } }));
    flush();
    expect(field('Ben').selectionStart).toBe(before + 6);
  });

  it('undoes only the changes of the person who asks', async () => {
    const { user, flush, field } = open('empty');
    await user.type(field('Ada'), 'abc');
    flush();
    await user.type(field('Ben'), 'def');
    flush();
    await user.click(field('Ada'));
    await user.keyboard('{Control>}z{/Control}');
    flush();
    expect(field('Ben')).toHaveValue('def');
    await user.click(screen.getByRole('button', { name: "Redo Ada's change" }));
    flush();
    expect(field('Ben')).toHaveValue('abcdef');
  });

  it('replays the changes and goes back to an earlier text', async () => {
    const { user, flush, field } = open('empty');
    await user.type(field('Ada'), 'abcd');
    flush();
    await user.click(screen.getByRole('tab', { name: 'Replay' }));
    fireEvent.change(screen.getByRole('slider'), { target: { value: '2' } });
    expect(screen.getByTestId('replay-text')).toHaveTextContent('ab');
    await user.click(screen.getByRole('button', { name: 'Go back to this' }));
    flush();
    expect(field('Ben')).toHaveValue('ab');
  });

  it('shows deleted characters and moves through them with the keyboard', async () => {
    const { user, field } = open('empty');
    await user.type(field('Ada'), 'ab{Backspace}');
    await user.click(screen.getByRole('tab', { name: 'To check' }));
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Characters' })).toHaveFocus();
    screen.getByRole('listbox').focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('option', { name: 'b, deleted' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Deleted by').nextElementSibling).toHaveTextContent('Ada');
  });

  it('starts a new text and brings the old one back', async () => {
    const { user, field } = open('example');
    await user.click(screen.getByRole('button', { name: 'New' }));
    expect(field('Ada')).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Bring it back' }));
    expect(field('Ada').value).toContain('Cappadocia');
  });

  it('lets a guest window write once it has met the main window', async () => {
    const { user, flush, field, openBus } = open('empty');
    const guest = newGuest(openBus);
    render(<GuestApp peer={guest} />);
    expect(field(guest.name)).toHaveAttribute('readonly');
    flush();
    await user.type(field(guest.name), 'Hello');
    flush();
    expect(field('Ada')).toHaveValue('Hello');
    expect(screen.getByText('Connected to Ada, Ben')).toBeInTheDocument();
  });
});
