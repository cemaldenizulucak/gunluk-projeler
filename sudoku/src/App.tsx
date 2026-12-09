import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Board } from './components/Board';
import { EditPanel, describeReport } from './components/EditPanel';
import { NumberPad } from './components/NumberPad';
import { StatsCard } from './components/StatsCard';
import { Toolbar } from './components/Toolbar';
import { useTheme } from './hooks/useTheme';
import { useTimer } from './hooks/useTimer';
import { formatTime, plural } from './lib/format';
import { DIFFICULTIES, DIFFICULTY_LABEL, generate, type Difficulty } from './lib/generator';
import { STORAGE_KEY, deserialize, digitCounts, emptyStats, isLocked, reducer, serialize, startGame, wrongCells, type Game, type State } from './lib/game';
import { randomSeed } from './lib/random';
import { fromHash, toHash } from './lib/share';
import { conflicts as findConflicts, type Grid } from './lib/sudoku';
import { run } from './lib/worker-client';

const LEVEL_NAME = (l: Game['level']) => (l === 'custom' ? 'Custom' : DIFFICULTY_LABEL[l]);

/** First load: a shared link wins, then a saved game, then a fresh medium puzzle. */
function init(): State {
  const saved = deserialize(localStorage.getItem(STORAGE_KEY));
  const shared = fromHash(window.location.hash);
  const stats = saved?.stats ?? emptyStats();
  if (shared?.kind === 'seed') {
    const g = saved?.game;
    if (g && g.mode === 'play' && g.level === shared.difficulty && g.seed === shared.seed) return saved!;
    const p = generate(shared.difficulty, shared.seed);
    return { stats, game: startGame({ puzzle: p.puzzle, solution: p.solution, level: p.difficulty, seed: p.seed }) };
  }
  if (shared?.kind === 'grid') {
    // Hand-entered puzzles are validated by the solver before they can be played.
    return { stats, game: { ...startGame({ puzzle: shared.grid, solution: null, level: 'custom', seed: null }), mode: 'edit', values: shared.grid, selected: 0 } };
  }
  if (saved) return saved;
  const p = generate('medium', randomSeed());
  return { stats, game: startGame({ puzzle: p.puzzle, solution: p.solution, level: p.difficulty, seed: p.seed }) };
}

export default function App() {
  const [state, dispatch] = useReducer(reducer, undefined, init);
  const { game, stats } = state;
  const { theme, toggle } = useTheme();
  const [level, setLevel] = useState<Difficulty>(game.level === 'custom' ? 'medium' : game.level);
  const [busy, setBusy] = useState<null | 'new' | 'solve'>(null);
  const [notice, setNotice] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const saved = useRef<Game | null>(null);

  const locked = isLocked(game);
  const conflicts = useMemo(() => findConflicts(game.values), [game.values]);
  const wrong = useMemo(() => wrongCells(game), [game]);
  const counts = useMemo(() => digitCounts(game.values), [game.values]);

  useTimer(game.mode === 'play' && game.status === 'playing' && !game.paused, dispatch);

  // Save on every change; corrupt or full storage must never break the game.
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, serialize(state));
    } catch {
      /* storage unavailable: keep playing in memory */
    }
  }, [state]);

  // Keep the address bar pointing at the current puzzle so it can be bookmarked or shared.
  useEffect(() => {
    const hash = game.mode === 'play' && game.seed !== null && game.level !== 'custom' ? toHash({ kind: 'seed', difficulty: game.level, seed: game.seed }) : '';
    const url = `${window.location.pathname}${window.location.search}${hash}`;
    if (window.location.hash !== hash) history.replaceState(null, '', url);
  }, [game.mode, game.level, game.seed]);

  const newGame = useCallback(
    async (d: Difficulty) => {
      setBusy('new');
      setNotice(null);
      setShareUrl(null);
      try {
        const puzzle = await run({ type: 'generate', difficulty: d, seed: randomSeed() });
        dispatch({ type: 'new', puzzle });
      } catch {
        setNotice({ kind: 'error', text: 'Could not create a puzzle. Please try again.' });
      } finally {
        setBusy(null);
      }
    },
    [dispatch],
  );

  const solveNow = useCallback(async () => {
    if (game.mode !== 'play') return;
    setBusy('solve');
    try {
      const report = await run({ type: 'solve', grid: game.puzzle });
      if (!report.solution) throw new Error('no solution');
      dispatch({ type: 'reveal', solution: report.solution });
      setNotice({ kind: 'info', text: `Backtracking solved it in ${report.ms < 1 ? 'under 1' : Math.round(report.ms)} ms after ${report.steps.toLocaleString('en-US')} ${report.steps === 1 ? 'guess' : 'guesses'}. Undo to keep playing.` });
    } catch {
      setNotice({ kind: 'error', text: 'The solver could not finish this puzzle.' });
    } finally {
      setBusy(null);
    }
  }, [game.mode, game.puzzle]);

  const solveCustom = useCallback(
    async (mode: 'play' | 'solve') => {
      const grid: Grid = game.values;
      if (findConflicts(grid).size > 0) {
        setNotice({ kind: 'error', text: 'Some digits repeat in a row, column or box (shown in red). Fix them first.' });
        return;
      }
      setBusy('solve');
      try {
        const report = await run({ type: 'solve', grid });
        const { ok, text } = describeReport(report);
        if (mode === 'play' && !ok) {
          setNotice({ kind: 'error', text });
        } else if (!report.solution) {
          setNotice({ kind: 'error', text });
        } else {
          dispatch({ type: 'play-custom', puzzle: grid, solution: report.solution });
          if (mode === 'solve') dispatch({ type: 'reveal', solution: report.solution });
          setNotice({ kind: ok ? 'info' : 'error', text: mode === 'solve' ? text : `${text} Good luck!` });
        }
      } catch {
        setNotice({ kind: 'error', text: 'The solver could not finish this puzzle.' });
      } finally {
        setBusy(null);
      }
    },
    [game.values],
  );

  const share = useCallback(async () => {
    if (game.mode !== 'play') return;
    const hash = game.seed !== null && game.level !== 'custom' ? toHash({ kind: 'seed', difficulty: game.level, seed: game.seed }) : toHash({ kind: 'grid', grid: game.puzzle });
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    try {
      await navigator.clipboard.writeText(url);
      setShareUrl(null);
      setNotice({ kind: 'info', text: 'Link copied. Anyone who opens it gets this exact puzzle.' });
    } catch {
      setShareUrl(url);
    }
  }, [game.mode, game.seed, game.level, game.puzzle]);

  // Keyboard: digits, arrows and shortcuts work anywhere except in text fields.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      const k = e.key;
      const mod = e.ctrlKey || e.metaKey;
      let action: Parameters<typeof dispatch>[0] | null = null;
      if (mod && k.toLowerCase() === 'z') action = { type: e.shiftKey ? 'redo' : 'undo' };
      else if (mod && k.toLowerCase() === 'y') action = { type: 'redo' };
      else if (mod || e.altKey) return;
      else if (/^[1-9]$/.test(k)) action = { type: 'input', n: Number(k) };
      else if (k === 'Backspace' || k === 'Delete' || k === '0') action = { type: 'erase' };
      else if (k === 'ArrowUp') action = { type: 'move', dr: -1, dc: 0 };
      else if (k === 'ArrowDown') action = { type: 'move', dr: 1, dc: 0 };
      else if (k === 'ArrowLeft') action = { type: 'move', dr: 0, dc: -1 };
      else if (k === 'ArrowRight') action = { type: 'move', dr: 0, dc: 1 };
      else if (k === 'n' || k === 'N') action = { type: 'toggle-notes' };
      else if (k === 'a' || k === 'A') action = { type: 'auto-notes' };
      else if (k === 'h' || k === 'H') action = { type: 'hint' };
      else if (k === 'p' || k === 'P') action = { type: 'pause', paused: !game.paused };
      else if (k === 'Escape') action = { type: 'dismiss-hint' };
      if (!action) return;
      e.preventDefault();
      dispatch(action);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game.paused]);

  const enterEdit = () => {
    saved.current = game.mode === 'play' ? game : saved.current;
    setNotice(null);
    setShareUrl(null);
    dispatch({ type: 'edit' });
  };
  const leaveEdit = () => {
    setNotice(null);
    if (saved.current) dispatch({ type: 'restore', game: saved.current });
    else void newGame(level);
  };

  const best = game.level !== 'custom' ? stats[game.level].bestMs : null;
  const filled = game.values.filter((v) => v > 0).length;

  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-3 py-4 sm:px-6">
      <header className="mb-4 flex items-center gap-3">
        <div aria-hidden className="grid h-9 w-9 grid-cols-3 gap-px overflow-hidden rounded-lg bg-teal-700 p-1">
          {[1, 0, 0, 0, 1, 0, 0, 0, 1].map((on, k) => (
            <span key={k} className={on ? 'rounded-[2px] bg-amber-300' : 'rounded-[2px] bg-teal-500/60'} />
          ))}
        </div>
        <div className="min-w-0">
          <h1 className="text-lg leading-tight font-bold">Sudoku Studio</h1>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">Generator · hints · backtracking solver</p>
        </div>
        <button type="button" className="btn ml-auto" onClick={toggle} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
          {theme === 'dark' ? '☀︎ Light' : '☾ Dark'}
        </button>
      </header>

      <main className="grid flex-1 gap-5 lg:grid-cols-[minmax(0,560px)_1fr]">
        <div className="mx-auto w-full max-w-[560px] space-y-3">
          {game.mode === 'play' && (
            <div className="flex items-center gap-2 text-sm tabular">
              <span className="pill pill-live">{LEVEL_NAME(game.level)}</span>
              <span className="pill" aria-label={`${plural(game.mistakes, 'mistake')}`}>
                ✗ {game.mistakes}
              </span>
              <span className="pill" aria-label={`${plural(game.hintsUsed, 'hint')} used`}>
                💡 {game.hintsUsed}
              </span>
              <span className="ml-auto font-mono text-base font-semibold" role="timer" aria-label={`Time ${formatTime(game.elapsedMs)}`}>
                {formatTime(game.elapsedMs)}
              </span>
              <button
                type="button"
                className="btn px-2 py-1"
                disabled={game.status !== 'playing'}
                onClick={() => dispatch({ type: 'pause', paused: !game.paused })}
                aria-keyshortcuts="P"
              >
                {game.paused ? 'Resume' : 'Pause'}
              </button>
            </div>
          )}

          <div className="relative">
            <Board game={game} conflicts={conflicts} wrong={wrong} dispatch={dispatch} hidden={game.paused} />
            {game.paused && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-lg bg-white/80 backdrop-blur-sm dark:bg-slate-950/80">
                <p className="text-xl font-semibold">Paused</p>
                <button type="button" className="btn btn-primary" onClick={() => dispatch({ type: 'pause', paused: false })} autoFocus>
                  Resume
                </button>
              </div>
            )}
            {game.status === 'won' && (
              <div role="dialog" aria-labelledby="won-title" className="absolute inset-x-4 top-1/2 -translate-y-1/2 rounded-xl border border-teal-200 bg-white/95 p-5 text-center shadow-xl dark:border-teal-800 dark:bg-slate-900/95">
                <p id="won-title" className="text-2xl font-bold">
                  Solved! 🎉
                </p>
                <p className="mt-1 text-sm text-slate-600 tabular dark:text-slate-300">
                  {LEVEL_NAME(game.level)} in {formatTime(game.elapsedMs)} · {plural(game.mistakes, 'mistake')} · {plural(game.hintsUsed, 'hint')}
                  {best !== null && best === game.elapsedMs && game.level !== 'custom' ? ' · new best!' : best !== null ? ` · best ${formatTime(best)}` : ''}
                </p>
                <button type="button" className="btn btn-primary mt-4" onClick={() => void newGame(level)} autoFocus>
                  Next puzzle
                </button>
              </div>
            )}
          </div>

          {game.hint && (
            <div role="status" className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
              <span aria-hidden>💡</span>
              <span className="flex-1">{game.hint.message}</span>
              <button type="button" className="text-xs underline" onClick={() => dispatch({ type: 'dismiss-hint' })}>
                OK
              </button>
            </div>
          )}

          <Toolbar game={game} locked={locked} dispatch={dispatch} />
          <NumberPad counts={counts} notesMode={game.mode === 'play' && game.notesMode} disabled={locked} dispatch={dispatch} />
          {game.mode === 'play' && (
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" aria-hidden>
              <div className="h-full bg-teal-500 transition-[width]" style={{ width: `${(filled / 81) * 100}%` }} />
            </div>
          )}
        </div>

        <aside className="space-y-4">
          {game.mode === 'edit' ? (
            <EditPanel
              grid={game.values}
              busy={busy === 'solve'}
              report={notice}
              onSolve={(m) => void solveCustom(m)}
              onLoad={(grid) => {
                setNotice(null);
                dispatch({ type: 'edit-load', grid });
              }}
              onClear={() => {
                setNotice(null);
                dispatch({ type: 'edit' });
              }}
              onCancel={leaveEdit}
            />
          ) : (
            <>
              <section className="card space-y-3" aria-labelledby="new-title">
                <h2 id="new-title" className="label">
                  New puzzle
                </h2>
                <fieldset className="grid grid-cols-4 gap-1.5">
                  <legend className="sr-only">Difficulty</legend>
                  {DIFFICULTIES.map((d) => (
                    <label key={d} className="choice">
                      <input type="radio" name="level" value={d} checked={level === d} onChange={() => setLevel(d)} className="sr-only" />
                      {DIFFICULTY_LABEL[d]}
                    </label>
                  ))}
                </fieldset>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn btn-primary" disabled={busy !== null} onClick={() => void newGame(level)}>
                    {busy === 'new' ? 'Generating…' : `New ${DIFFICULTY_LABEL[level].toLowerCase()} game`}
                  </button>
                  <button type="button" className="btn" onClick={() => dispatch({ type: 'restart' })} disabled={game.past.length === 0 && game.elapsedMs < 1000}>
                    Restart
                  </button>
                  <button type="button" className="btn" onClick={enterEdit}>
                    Enter a puzzle
                  </button>
                </div>
              </section>

              <section className="card space-y-3" aria-labelledby="solver-title">
                <h2 id="solver-title" className="label">
                  Solver
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Runs a backtracking search in a Web Worker, always filling the cell with the fewest options first.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn" disabled={busy !== null || game.status !== 'playing'} onClick={() => void solveNow()}>
                    {busy === 'solve' ? 'Solving…' : 'Solve puzzle'}
                  </button>
                  <button type="button" className="btn" onClick={() => void share()}>
                    Share puzzle
                  </button>
                </div>
                {notice && (
                  <p role={notice.kind === 'error' ? 'alert' : 'status'} className={`rounded-md px-3 py-2 text-sm ${notice.kind === 'error' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300' : 'bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-200'}`}>
                    {notice.text}
                  </p>
                )}
                {shareUrl && (
                  <div>
                    <label htmlFor="share-url" className="label">
                      Copy this link
                    </label>
                    <input id="share-url" className="field font-mono text-xs" readOnly value={shareUrl} onFocus={(e) => e.currentTarget.select()} />
                  </div>
                )}
              </section>

              <StatsCard stats={stats} />
            </>
          )}

          <details className="card text-sm">
            <summary className="cursor-pointer font-semibold">Keyboard shortcuts</summary>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-slate-600 dark:text-slate-300">
              <dt className="font-mono">←↑→↓</dt>
              <dd>Move</dd>
              <dt className="font-mono">1-9</dt>
              <dd>Enter digit (again to clear)</dd>
              <dt className="font-mono">⌫ / 0</dt>
              <dd>Erase</dd>
              <dt className="font-mono">N</dt>
              <dd>Notes mode</dd>
              <dt className="font-mono">A</dt>
              <dd>Fill all notes</dd>
              <dt className="font-mono">H</dt>
              <dd>Hint</dd>
              <dt className="font-mono">P</dt>
              <dd>Pause</dd>
              <dt className="font-mono">Ctrl+Z / Y</dt>
              <dd>Undo / redo</dd>
            </dl>
          </details>
        </aside>
      </main>

      <footer className="mt-8 text-center text-xs text-slate-500 dark:text-slate-400">
        Progress is saved in this browser. Built with React, TypeScript and a Web Worker.
      </footer>
    </div>
  );
}
