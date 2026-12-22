import { Controls, REPEAT_DELAY } from './controls';
import { GameSession, type Result } from './session';

const FRAME = 1000 / 60;

describe('Controls', () => {
  it('fires once on press, then repeats after a delay', () => {
    const controls = new Controls();
    controls.press('L');
    const polls = Array.from({ length: REPEAT_DELAY + 5 }, () => controls.poll().length);
    expect(polls[0]).toBe(1);
    expect(polls.slice(1, REPEAT_DELAY).every((n) => n === 0)).toBe(true);
    expect(polls.slice(REPEAT_DELAY).reduce((a, b) => a + b)).toBe(3);
  });
  it('keeps a tap that is released before the next frame', () => {
    const controls = new Controls();
    controls.press('R');
    controls.release('R');
    expect(controls.poll()).toEqual(['R']);
    expect(controls.poll()).toEqual([]);
  });
  it('lets the latest direction win and falls back when it is released', () => {
    const controls = new Controls();
    controls.press('L');
    controls.press('R');
    const seen = Array.from({ length: 20 }, () => controls.poll()).slice(1).flat();
    expect(new Set(seen)).toEqual(new Set(['R']));
    controls.release('R');
    expect(new Set(Array.from({ length: 20 }, () => controls.poll()).flat())).toEqual(new Set(['L']));
  });
});

describe('GameSession', () => {
  it('converts time to fixed frames regardless of the refresh rate', () => {
    const slow = new GameSession();
    const fast = new GameSession();
    slow.start('marathon', 'x');
    fast.start('marathon', 'x');
    for (let i = 0; i < 30; i++) slow.advance(FRAME * 2);
    for (let i = 0; i < 120; i++) fast.advance(FRAME / 2);
    expect(slow.state.frame).toBe(60);
    expect(fast.state).toEqual(slow.state);
  });
  it('does not fast-forward after a stall, and stands still while paused', () => {
    const session = new GameSession();
    session.start('marathon', 'x');
    session.advance(60_000);
    expect(session.state.frame).toBeLessThanOrEqual(6);
    session.pause();
    const { frame } = session.state;
    session.advance(1000);
    expect(session.state.frame).toBe(frame);
  });
  it('notifies React only when something visible changes', () => {
    const session = new GameSession();
    const listener = vi.fn();
    session.start('marathon', 'x');
    session.subscribe(listener);
    for (let i = 0; i < 20; i++) session.advance(FRAME);
    expect(listener).not.toHaveBeenCalled();
    session.controls.press('S');
    session.advance(FRAME);
    expect(listener).toHaveBeenCalledTimes(1);
  });
  it('records a live run that replays to the same result, at any speed', () => {
    const session = new GameSession();
    let result: Result | undefined;
    session.onFinish = (r) => (result = r);
    session.start('marathon', 'live');
    while (!result) {
      session.controls.press('H');
      session.advance(FRAME);
    }
    const live = session.state;
    session.onFinish = vi.fn();
    session.watch(result.replay);
    session.setSpeed(4);
    while (session.getSnapshot().status === 'playing') session.advance(FRAME);
    expect(session.state).toEqual(live);
    expect(session.onFinish).not.toHaveBeenCalled();
  });
});
