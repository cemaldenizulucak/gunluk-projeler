import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { GameSession } from './engine/session';

const FRAME = 1000 / 60;

/** Renders with a session whose clock only moves when the test says so. */
function setup() {
  vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(0);
  const session = new GameSession();
  render(<App session={session} />);
  const frames = (n: number) => act(() => { for (let i = 0; i < n; i++) session.advance(FRAME); });
  return { session, frames, user: userEvent.setup() };
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });

/** Drops everything in the middle until the shaft is full. */
function bury(session: GameSession) {
  act(() => {
    while (session.getSnapshot().status === 'playing') {
      session.controls.press('H');
      session.advance(FRAME);
    }
  });
}

afterEach(() => history.replaceState(null, '', '/'));

describe('App', () => {
  it('starts on the menu and explains each mode', async () => {
    const { user, session } = setup();
    expect(button('Start digging')).toHaveFocus();
    await user.click(screen.getByRole('radio', { name: 'Sprint' }));
    expect(screen.getByText(/Clear 30 layers/)).toBeInTheDocument();
    await user.click(button('Start digging'));
    expect(session.getSnapshot()).toMatchObject({ status: 'playing', mode: 'sprint' });
    expect(screen.getByText('/ 30')).toBeInTheDocument();
  });

  it('plays from the keyboard', async () => {
    const { user, session, frames } = setup();
    await user.click(button('Start digging'));
    const { x } = session.state.piece!;
    fireEvent.keyDown(window, { code: 'ArrowLeft' });
    fireEvent.keyUp(window, { code: 'ArrowLeft' });
    frames(1);
    expect(session.state.piece!.x).toBe(x - 1);
    fireEvent.keyDown(window, { code: 'Space' });
    frames(1);
    expect(session.state.board.some(Boolean)).toBe(true);
    expect(screen.getByLabelText('Run stats')).not.toHaveTextContent('Score0T');
  });

  it('pauses with P, on blur, and resumes', async () => {
    const { user, session } = setup();
    await user.click(button('Start digging'));
    fireEvent.keyDown(window, { code: 'KeyP' });
    expect(screen.getByRole('heading', { name: 'Paused' })).toBeInTheDocument();
    fireEvent.keyDown(window, { code: 'KeyP' });
    expect(session.getSnapshot().status).toBe('playing');
    fireEvent.blur(window);
    expect(session.getSnapshot().status).toBe('paused');
    await user.click(within(screen.getByRole('region', { name: 'Paused' })).getByRole('button', { name: 'Resume' }));
    expect(session.getSnapshot().status).toBe('playing');
  });

  it('saves a finished run, then replays it', async () => {
    const { user, session } = setup();
    await user.click(button('Start digging'));
    bury(session);
    expect(screen.getByRole('heading', { name: 'Buried' })).toBeInTheDocument();
    expect(screen.getByText('New best run!')).toBeInTheDocument();
    const score = session.state.score;
    expect(JSON.parse(localStorage.getItem('strata:records')!).marathon[0].score).toBe(score);

    await user.click(button('Watch replay'));
    expect(screen.getByRole('group', { name: 'Replay speed' })).toBeInTheDocument();
    await user.click(button('4×'));
    act(() => { while (session.getSnapshot().status === 'playing') session.advance(FRAME); });
    expect(screen.getByRole('heading', { name: 'Replay finished' })).toBeInTheDocument();
    expect(session.state.score).toBe(score);
    expect(screen.getAllByRole('button', { name: /^Watch replay of/ })).toHaveLength(1);
  });

  it('does not restart when the player is still mashing Space at the end', async () => {
    const { user, session } = setup();
    await user.click(button('Start digging'));
    bury(session);
    expect(screen.getByRole('heading', { name: 'Buried' })).toHaveFocus();
    await user.keyboard('   ');
    expect(session.getSnapshot().status).toBe('finished');
  });

  it('copies a challenge link, and shows the text when copying is blocked', async () => {
    const { user, session } = setup();
    await user.click(button('Start digging'));
    bury(session);
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValueOnce();
    await user.click(button('Copy result and challenge link'));
    expect(write.mock.calls[0]![0]).toContain(`#mode=marathon&seed=${session.getSnapshot().seed}`);
    write.mockRejectedValueOnce(new Error('denied'));
    await user.click(button('Copied'));
    expect(screen.getByRole('textbox', { name: 'Result text' })).toHaveValue(write.mock.calls[0]![0]);
  });

  it('opens a challenge link with its seed, or lets you leave it', async () => {
    history.replaceState(null, '', '/#mode=daily&seed=2026-12-01');
    const { user, session } = setup();
    await user.click(button('Accept challenge'));
    expect(session.getSnapshot()).toMatchObject({ mode: 'daily', seed: '2026-12-01' });
    act(() => session.quit());
    await user.click(button('Play something else'));
    expect(button('Start digging')).toBeInTheDocument();
    expect(location.hash).toBe('');
  });

  it('plays the demo without saving it', async () => {
    const { user, session } = setup();
    await user.click(button('Watch a demo'));
    act(() => { while (session.getSnapshot().status === 'playing') session.advance(FRAME); });
    expect(session.state).toMatchObject({ phase: 'won', layers: 30 });
    expect(localStorage.getItem('strata:records')).toBeNull();
    await user.click(button('Play a run'));
    expect(button('Start digging')).toBeInTheDocument();
  });

  it('warns when the browser blocks saving', async () => {
    const { user, session } = setup();
    await user.click(button('Start digging'));
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    bury(session);
    expect(screen.getByRole('alert')).toHaveTextContent(/blocked saving/);
  });

  it('works with touch buttons and keeps the drill disabled until earned', async () => {
    const { user, session, frames } = setup();
    expect(button('Move left')).toBeDisabled();
    await user.click(button('Start digging'));
    expect(button('Use drill')).toBeDisabled();
    const { x } = session.state.piece!;
    fireEvent.pointerDown(button('Move right'));
    fireEvent.pointerUp(button('Move right'));
    frames(1);
    expect(session.state.piece!.x).toBe(x + 1);
  });

  it('remembers theme, guide and sound', async () => {
    const { user } = setup();
    await user.click(button('Dark'));
    fireEvent.keyDown(window, { code: 'KeyG' });
    fireEvent.keyDown(window, { code: 'KeyM' });
    expect(document.documentElement).toHaveClass('dark');
    expect(JSON.parse(localStorage.getItem('strata:settings')!)).toEqual({ theme: 'dark', guide: false, sound: false });
    document.documentElement.classList.remove('dark');
  });
});
