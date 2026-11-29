import { useCallback, useEffect, useReducer } from 'react';
import { parseBoard, sampleBoard, type Board } from '../lib/board';

export const STORAGE_KEY = 'kanban-board:v2';
const HISTORY_LIMIT = 20;

interface State {
  board: Board;
  history: Board[]; // undo stack of previous immutable boards
}

type Action =
  | { type: 'commit'; next: Board; remember?: boolean }
  | { type: 'undo' };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'commit':
      if (action.next === state.board) return state;
      return {
        board: action.next,
        history: action.remember ? [state.board, ...state.history].slice(0, HISTORY_LIMIT) : state.history,
      };
    case 'undo': {
      const [prev, ...rest] = state.history;
      return prev ? { board: prev, history: rest } : state;
    }
  }
}

export function loadBoard(storage: Storage | undefined = globalThis.localStorage): Board {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    return raw ? parseBoard(raw) : sampleBoard();
  } catch {
    return sampleBoard(); // corrupted storage must never break the app
  }
}

/** Board state with undo history, persisted to localStorage. */
export function useBoard() {
  const [state, dispatch] = useReducer(reducer, undefined, () => ({ board: loadBoard(), history: [] }));

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.board));
    } catch {
      /* storage full or blocked: keep working in memory */
    }
  }, [state.board]);

  /** Apply an update function to the current board. `remember` makes it undoable. */
  const update = useCallback(
    (fn: (b: Board) => Board, remember = false) => dispatch({ type: 'commit', next: fn(state.board), remember }),
    [state.board],
  );
  const undo = useCallback(() => dispatch({ type: 'undo' }), []);

  return { board: state.board, canUndo: state.history.length > 0, update, undo };
}
