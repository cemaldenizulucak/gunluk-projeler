import { memo, useMemo } from 'react';
import type { Options } from '../engine/diff';
import { diffWords, type Segment } from '../engine/inline';
import type { Side } from '../state/store';

/** Rendering a line of a million characters would freeze the page. */
const MAX_SHOWN = 5000;

function Text({ text, segments }: { text: string; segments?: Segment[] }) {
  if (segments) return segments.map((s, i) => (s.changed ? <mark key={i}>{s.text}</mark> : s.text));
  if (text.length > MAX_SHOWN) {
    return <>{text.slice(0, MAX_SHOWN)}<em className="text-muted"> … {(text.length - MAX_SHOWN).toLocaleString('en-US')} more characters</em></>;
  }
  return text;
}

/** How a changed line looks: which side it is from, whether it moved, whether it is left out of the result. */
export interface LineState {
  moved: boolean;
  dropped: boolean;
}

const tone = (side: Side, { moved, dropped }: LineState) => (dropped ? 'is-dropped' : moved ? 'is-moved' : side === 'old' ? 'is-old' : 'is-new');

function Sign({ side, state }: { side: Side; state: LineState }) {
  const colour = state.dropped ? 'text-muted' : state.moved ? 'text-moved' : side === 'old' ? 'text-old' : 'text-new';
  return (
    <span className={`sign ${colour}`}>
      <span aria-hidden>{state.moved ? (side === 'old' ? '↗' : '↘') : side === 'old' ? '−' : '+'}</span>
      <span className="sr-only">{state.moved ? (side === 'old' ? 'moved away' : 'moved here') : side === 'old' ? 'removed' : 'added'}</span>
    </span>
  );
}

const HALF = 'grid min-w-0 grid-cols-[2.25rem_1rem_minmax(0,1fr)] md:grid-cols-[3.5rem_1.25rem_minmax(0,1fr)]';
const FULL = 'grid grid-cols-[2.5rem_2.5rem_1.25rem_minmax(0,1fr)] md:grid-cols-[3.5rem_3.5rem_1.25rem_minmax(0,1fr)]';

function useWords(a: string | null, b: string | null, paired: boolean, options: Options) {
  return useMemo(() => (paired && a !== null && b !== null ? diffWords(a, b, options) : null), [a, b, paired, options]);
}

interface SplitProps {
  a: number;
  b: number;
  textA: string | null;
  textB: string | null;
  /** Null for unchanged lines. */
  oldState: LineState | null;
  newState: LineState | null;
  paired: boolean;
  options: Options;
}

export const SplitLine = memo(function SplitLine({ a, b, textA, textB, oldState, newState, paired, options }: SplitProps) {
  const words = useWords(textA, textB, paired, options);
  const half = (side: Side, line: number, text: string | null, state: LineState | null, segments?: Segment[]) =>
    text === null ? (
      <div className="bg-bar/60" />
    ) : (
      <div className={`${HALF} pr-2 ${state ? tone(side, state) : ''}`}>
        <span className="num">{line + 1}</span>
        {state ? <Sign side={side} state={state} /> : <span />}
        <span className="code"><Text text={text} segments={segments} /></span>
      </div>
    );
  return (
    <div className="grid grid-cols-2 divide-x divide-line">
      {half('old', a, textA, oldState, words?.[0])}
      {half('new', b, textB, newState, words?.[1])}
    </div>
  );
});

export const SameLine = memo(function SameLine({ a, b, text }: { a: number; b: number; text: string }) {
  return (
    <div className={`${FULL} pr-2`}>
      <span className="num">{a + 1}</span>
      <span className="num">{b + 1}</span>
      <span />
      <span className="code"><Text text={text} /></span>
    </div>
  );
});

interface UnifiedProps {
  side: Side;
  line: number;
  text: string;
  other: string | null;
  state: LineState;
  options: Options;
}

export const ChangedLine = memo(function ChangedLine({ side, line, text, other, state, options }: UnifiedProps) {
  const words = useWords(side === 'old' ? text : other, side === 'old' ? other : text, other !== null, options);
  return (
    <div className={`${FULL} pr-2 ${tone(side, state)}`}>
      <span className="num">{side === 'old' && line + 1}</span>
      <span className="num">{side === 'new' && line + 1}</span>
      <Sign side={side} state={state} />
      <span className="code"><Text text={text} segments={words?.[side === 'old' ? 0 : 1]} /></span>
    </div>
  );
});
