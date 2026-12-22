import { useEffect, useEffectEvent } from 'react';
import type { Input } from '../engine/game';
import type { GameSession } from '../engine/session';

const GAME_KEYS: Record<string, Input> = {
  ArrowLeft: 'L', KeyA: 'L',
  ArrowRight: 'R', KeyD: 'R',
  ArrowDown: 'S', KeyS: 'S',
  ArrowUp: 'X', KeyX: 'X', KeyW: 'X',
  KeyZ: 'Z',
  Space: 'H',
  KeyC: 'D',
};

export interface Shortcuts {
  togglePause: () => void;
  toggleSound: () => void;
  toggleGuide: () => void;
}

export function useKeyboard(session: GameSession, shortcuts: Shortcuts): void {
  const onDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target as HTMLElement;
    const { status, replaying } = session.getSnapshot();
    // Space must still press a focused button.
    if (event.code === 'Space' && target.closest?.('button, a')) return;

    if (event.code === 'KeyP' || event.code === 'Escape') {
      if (!event.repeat) shortcuts.togglePause();
    } else if (event.code === 'KeyM') {
      if (!event.repeat) shortcuts.toggleSound();
    } else if (event.code === 'KeyG') {
      if (!event.repeat) shortcuts.toggleGuide();
    } else {
      const input = GAME_KEYS[event.code];
      if (!input || status !== 'playing') return;
      // Arrows and Space would scroll the page.
      event.preventDefault();
      if (!event.repeat && !replaying) session.controls.press(input);
    }
  });

  useEffect(() => {
    const down = (event: KeyboardEvent) => onDown(event);
    const up = (event: KeyboardEvent) => {
      const input = GAME_KEYS[event.code];
      if (input) session.controls.release(input);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [session]);
}
