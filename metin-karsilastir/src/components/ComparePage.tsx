import { useVirtualizer } from '@tanstack/react-virtual';
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import type { Diff } from '../engine/diff';
import { choiceFor, hunkKey, moveProblem, type Choice } from '../engine/merge';
import { buildRows, type Row } from '../engine/rows';
import { splitLines } from '../engine/text';
import { lineRange, plural } from '../lib/words';
import { useWide } from '../lib/useWide';
import { useApp } from '../state/context';
import { HunkHead, type MoveNote } from './HunkHead';
import { Icon } from './Icon';
import { ChangedLine, SameLine, SplitLine } from './Lines';
import { Overview } from './Overview';

export function ComparePage() {
  const diff = useApp((s) => s.diff);
  const comparing = useApp((s) => s.comparing);
  const setPage = useApp((s) => s.setPage);
  const empty = useApp((s) => s.old.text === '' && s.new.text === '');

  if (empty) {
    return (
      <Notice title="Nothing to compare yet">
        <p>Paste two texts, drop two files on this window, or open a sample from the top bar.</p>
        <button type="button" className="btn mt-4" onClick={() => setPage('texts')}>Add texts</button>
      </Notice>
    );
  }
  // Line numbers in an outdated comparison would point at the wrong lines.
  if (!diff || comparing) return <Notice title="Comparing…" />;
  return <Comparison diff={diff} />;
}

function Notice({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center p-8 text-center" role="status">
      <h2 className="text-xl font-semibold">{title}</h2>
      <div className="mt-2 max-w-md text-muted">{children}</div>
    </main>
  );
}

function Comparison({ diff }: { diff: Diff }) {
  const before = useApp((s) => s.old);
  const after = useApp((s) => s.new);
  const options = useApp((s) => s.options);
  const choices = useApp((s) => s.choices);
  const active = useApp((s) => s.active);
  const fold = useApp((s) => s.fold);
  const chosenLayout = useApp((s) => s.layout);
  const { setActive, choose, undo, redo } = useActions();
  const wide = useWide();
  const layout = chosenLayout ?? (wide ? 'split' : 'unified');

  const a = useMemo(() => splitLines(before.text), [before.text]);
  const b = useMemo(() => splitLines(after.text), [after.text]);
  const [opened, setOpened] = useState<ReadonlySet<number>>(new Set());
  const { hunks, moves } = diff;
  const rows = useMemo(() => buildRows(hunks, a.length, { layout, fold, opened }), [hunks, a, layout, fold, opened]);
  const headRow = useMemo(() => rows.flatMap((row, i) => (row.type === 'head' ? [i] : [])), [rows]);

  const moved = useMemo(() => {
    const [old, now] = [new Set<number>(), new Set<number>()];
    for (const m of moves) {
      for (let k = 0; k < m.length; k++) {
        old.add(m.a + k);
        now.add(m.b + k);
      }
    }
    return { old, new: now };
  }, [moves]);
  const isMoved = useCallback((side: 'old' | 'new', line: number) => moved[side].has(line), [moved]);

  const scroller = useRef<HTMLDivElement>(null);
  const virtual = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: (i) => (rows[i]!.type === 'head' ? 42 : rows[i]!.type === 'fold' ? 36 : 22),
    getItemKey: (i) => rowKey(rows[i]!, layout),
    overscan: 12,
  });

  const go = (hunk: number) => {
    if (hunk < 0 || hunk >= hunks.length) return;
    setActive(hunk);
    // A few lines above the change show where it is.
    virtual.scrollToIndex(Math.max(headRow[hunk]! - 3, 0), { align: 'start' });
  };
  /** Next or previous change. Without a selected change, start from what is on screen. */
  const step = (by: 1 | -1) => {
    if (active >= 0) return go(Math.min(Math.max(active + by, 0), hunks.length - 1));
    const top = virtual.range?.startIndex ?? 0;
    const next = headRow.findIndex((row) => row >= top);
    go(by === 1 ? (next === -1 ? hunks.length - 1 : next) : (next === -1 ? hunks.length : next) - 1);
  };
  const chooseFor = (hunk: number, choice: Choice | null) => {
    setActive(hunk);
    choose([hunkKey(hunks[hunk]!)], choice);
  };

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (target.closest('input:not([type=checkbox]), textarea, select, dialog')) return;
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && !event.altKey) {
      if (key === 'z' && !event.shiftKey) undo();
      else if (key === 'y' || key === 'z') redo();
      else return;
      event.preventDefault();
      return;
    }
    if (event.altKey) return;
    const choice = ({ 1: 'old', 2: 'new', 3: 'both', 0: null } as const)[key];
    if (key === 'j' || key === 'n') step(1);
    else if (key === 'k' || key === 'p') step(-1);
    else if (choice !== undefined && active >= 0) chooseFor(active, choice);
    else return;
    event.preventDefault();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const movesOf = useMemo(() => {
    const map = new Map<number, typeof moves>();
    for (const move of moves) for (const h of [move.from, move.to]) map.set(h, [...(map.get(h) ?? []), move]);
    return map;
  }, [moves]);

  const notes = (h: number): MoveNote[] =>
    (movesOf.get(h) ?? []).map((move) => {
      const leaving = move.from === h;
      const problem = moveProblem(move, hunks, choices);
      const choice = choiceFor(choices, hunks[h]!);
      // Once the block is kept at this end, the other end has to leave it out, and the other way round.
      const fix = leaving ? (choice === 'new' ? 'new' : 'old') : choice === 'old' ? 'old' : 'new';
      return {
        other: leaving ? move.to : move.from,
        text: leaving
          ? `${plural(move.length, 'line')} moved to ${lineRange(move.b, move.b + move.length)}`
          : `${plural(move.length, 'line')} moved here from ${lineRange(move.a, move.a + move.length)}`,
        problem: problem && (problem === 'missing' ? 'With these choices the moved block is missing from the result.' : 'With these choices the moved block is in the result twice.'),
        fix,
      };
    });

  const lineState = (side: 'old' | 'new', line: number, h: number) => {
    const choice = choices[hunkKey(hunks[h]!)];
    return { moved: moved[side].has(line), dropped: choice !== undefined && choice !== 'both' && choice !== side };
  };

  const renderRow = (row: Row) => {
    switch (row.type) {
      case 'head':
        return (
          <HunkHead
            hunk={hunks[row.hunk]!}
            index={row.hunk}
            count={hunks.length}
            choice={choices[hunkKey(hunks[row.hunk]!)] ?? null}
            active={active === row.hunk}
            notes={notes(row.hunk)}
            onChoose={(choice) => chooseFor(row.hunk, choice)}
            onFix={(hunk, choice) => choose([hunkKey(hunks[hunk]!)], choice)}
            onGo={go}
          />
        );
      case 'fold':
        return (
          <button type="button" className="flex h-9 w-full items-center gap-2 px-3 text-sm text-muted hover:bg-bar" onClick={() => setOpened(new Set([...opened, row.a]))}>
            <Icon name="unfold" />Show {plural(row.count, 'unchanged line')}
          </button>
        );
      case 'same':
        return layout === 'split'
          ? <SplitLine a={row.a} b={row.b} textA={a[row.a]!} textB={b[row.b]!} oldState={null} newState={null} paired={false} options={options} />
          : <SameLine a={row.a} b={row.b} text={b[row.b]!} />;
      case 'split':
        return (
          <SplitLine
            a={row.a} b={row.b} paired={row.paired} options={options}
            textA={row.a < 0 ? null : a[row.a]!}
            textB={row.b < 0 ? null : b[row.b]!}
            oldState={lineState('old', row.a, row.hunk)}
            newState={lineState('new', row.b, row.hunk)}
          />
        );
      default:
        return (
          <ChangedLine
            side={row.type} line={row.line} options={options}
            text={(row.type === 'old' ? a : b)[row.line]!}
            other={row.pair < 0 ? null : (row.type === 'old' ? b : a)[row.pair]!}
            state={lineState(row.type, row.line, row.hunk)}
          />
        );
    }
  };

  const items = virtual.getVirtualItems();
  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <Toolbar diff={diff} layout={layout} onStep={step} />
      {hunks.length === 0 ? (
        <Notice title={before.text === after.text ? 'The texts are the same' : 'No differences with these settings'}>
          <p>
            {before.text === after.text
              ? before.eol === after.eol ? `All ${plural(a.length, 'line')} match.` : `Only the line endings differ: the old text uses ${before.eol}, the new one ${after.eol}.`
              : 'The texts differ only in what you chose to ignore.'}
          </p>
        </Notice>
      ) : (
        <>
          {layout === 'split' && (
            <div className="grid grid-cols-2 divide-x divide-line border-b border-line text-sm sm:pr-6">
              <p className="truncate px-3 py-1.5"><b className="mr-2 font-semibold text-old">Old</b>{before.name}</p>
              <p className="truncate px-3 py-1.5"><b className="mr-2 font-semibold text-new">New</b>{after.name}</p>
            </div>
          )}
          <div className="flex min-h-0 flex-1">
            <div ref={scroller} className="min-w-0 flex-1 overflow-y-auto -outline-offset-2" tabIndex={0} role="region" aria-label="Differences" data-scroller>
              <div className="relative" style={{ height: virtual.getTotalSize() }}>
                <div className="absolute inset-x-0 top-0" style={{ transform: `translateY(${items[0]?.start ?? 0}px)` }}>
                  {items.map((item) => (
                    <div key={item.key} data-index={item.index} ref={virtual.measureElement}>{renderRow(rows[item.index]!)}</div>
                  ))}
                </div>
              </div>
            </div>
            <Overview
              rows={rows}
              first={virtual.range?.startIndex ?? 0}
              last={virtual.range?.endIndex ?? 0}
              isMoved={isMoved}
              onJump={(row) => virtual.scrollToIndex(Math.min(row, rows.length - 1), { align: 'center' })}
            />
          </div>
        </>
      )}
      <p className="sr-only" aria-live="polite">{active >= 0 && `Change ${active + 1} of ${hunks.length}`}</p>
    </main>
  );
}

function rowKey(row: Row, layout: string) {
  if (row.type === 'head') return `head${row.hunk}`;
  if (row.type === 'fold') return `fold${row.a}`;
  if (row.type === 'same') return `${layout}same${row.a}`;
  return row.type === 'split' ? `split${row.a}/${row.b}/${row.hunk}` : `${row.type}${row.line}`;
}

function useActions() {
  return {
    setActive: useApp((s) => s.setActive),
    choose: useApp((s) => s.choose),
    undo: useApp((s) => s.undo),
    redo: useApp((s) => s.redo),
  };
}

function Toolbar({ diff, layout, onStep }: { diff: Diff; layout: 'split' | 'unified'; onStep: (by: 1 | -1) => void }) {
  const { hunks, moves } = diff;
  const options = useApp((s) => s.options);
  const setOptions = useApp((s) => s.setOptions);
  const setLayout = useApp((s) => s.setLayout);
  const fold = useApp((s) => s.fold);
  const setFold = useApp((s) => s.setFold);
  const choices = useApp((s) => s.choices);
  const active = useApp((s) => s.active);
  const canUndo = useApp((s) => s.past.length > 0);
  const canRedo = useApp((s) => s.future.length > 0);
  const { choose, undo, redo } = useActions();

  const movedLines = moves.reduce((sum, m) => sum + m.length, 0);
  const removed = hunks.reduce((sum, h) => sum + h.a1 - h.a0, 0) - movedLines;
  const added = hunks.reduce((sum, h) => sum + h.b1 - h.b0, 0) - movedLines;
  const keys = hunks.map(hunkKey);
  const decided = keys.filter((key) => choices[key]).length;

  return (
    <div className="border-b border-line">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 px-3 py-2 sm:px-4">
        <div className="flex items-center gap-1">
          <button type="button" className="btn btn-icon" aria-label="Previous change" disabled={hunks.length === 0} onClick={() => onStep(-1)}><Icon name="up" /></button>
          <button type="button" className="btn btn-icon" aria-label="Next change" disabled={hunks.length === 0} onClick={() => onStep(1)}><Icon name="down" /></button>
          <span className="ml-2 text-sm font-semibold whitespace-nowrap tabular-nums">
            {active >= 0 ? `Change ${active + 1} of ${hunks.length.toLocaleString('en-US')}` : plural(hunks.length, 'change')}
          </span>
        </div>
        <p className="flex flex-wrap gap-x-3 text-sm font-medium tabular-nums">
          <span className="text-old">−{removed.toLocaleString('en-US')} removed</span>
          <span className="text-new">+{added.toLocaleString('en-US')} added</span>
          {movedLines > 0 && <span className="text-moved">↗ {movedLines.toLocaleString('en-US')} moved</span>}
        </p>
        <div className="flex items-center gap-1 lg:ml-auto">
          <span className="mr-2 text-sm text-muted tabular-nums">{decided} of {hunks.length.toLocaleString('en-US')} decided</span>
          <button type="button" className="btn btn-quiet" disabled={hunks.length === 0} onClick={() => choose(keys, 'old')}>All old</button>
          <button type="button" className="btn btn-quiet" disabled={hunks.length === 0} onClick={() => choose(keys, 'new')}>All new</button>
          <button type="button" className="btn btn-quiet btn-icon" aria-label="Undo choice" disabled={!canUndo} onClick={undo}><Icon name="undo" /></button>
          <button type="button" className="btn btn-quiet btn-icon" aria-label="Redo choice" disabled={!canRedo} onClick={redo}><Icon name="redo" /></button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 border-t border-line px-3 py-1.5 sm:px-4">
        <div className="segments" role="group" aria-label="Layout">
          <button type="button" aria-pressed={layout === 'split'} onClick={() => setLayout('split')}>Side by side</button>
          <button type="button" aria-pressed={layout === 'unified'} onClick={() => setLayout('unified')}>One column</button>
        </div>
        <label className="check"><input type="checkbox" checked={fold} onChange={(e) => setFold(e.target.checked)} />Hide unchanged</label>
        <label className="check"><input type="checkbox" checked={options.ignoreSpaces} onChange={(e) => setOptions({ ignoreSpaces: e.target.checked })} />Ignore spaces</label>
        <label className="check"><input type="checkbox" checked={options.ignoreCase} onChange={(e) => setOptions({ ignoreCase: e.target.checked })} />Ignore letter case</label>
        {!diff.minimal && <p className="text-sm text-muted">These texts are very different, so some matching lines may be shown as changed.</p>}
      </div>
    </div>
  );
}
