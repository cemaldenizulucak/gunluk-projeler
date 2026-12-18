import { useId, useState } from 'react';
import { contrastRatio, formatRatio, normalizeHex, readableText } from '../lib/color';
import { colorName } from '../lib/names';
import { CloseIcon, CopyIcon, LeftIcon, LockIcon, RightIcon, UnlockIcon } from './Icons';

interface Props {
  index: number;
  count: number;
  hex: string;
  /** What is painted: the real colour, or its colour-blindness simulation. */
  display: string;
  locked: boolean;
  selected: boolean;
  canRemove: boolean;
  onSelect: () => void;
  onHex: (hex: string) => void;
  onLock: () => void;
  onCopy: () => void;
  onMove: (to: number) => void;
  onRemove: () => void;
}

export function Swatch(p: Props) {
  const text = readableText(p.display);
  const name = colorName(p.hex);
  const ratio = contrastRatio(p.display, text);
  const n = p.index + 1;
  return (
    <li
      className="group relative flex min-h-24 flex-1 flex-row items-center justify-between gap-2 px-3 py-2 transition-[flex-grow] duration-200 sm:min-h-0 sm:flex-col sm:justify-end sm:px-2 sm:pb-5 data-[selected=true]:sm:flex-[1.25]"
      style={{ backgroundColor: p.display, color: text }}
      data-selected={p.selected}
      aria-label={`Colour ${n}: ${name} ${p.hex}${p.locked ? ', locked' : ''}`}
    >
      <button
        type="button"
        onClick={p.onSelect}
        aria-pressed={p.selected}
        aria-label={`Show details for colour ${n}`}
        className="absolute inset-0 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-current focus-visible:ring-inset"
      />
      <div className="relative order-2 flex gap-0.5 sm:order-1 sm:mb-auto sm:flex-col sm:pt-4 sm:opacity-70 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
        <SwatchButton label={p.locked ? `Unlock colour ${n}` : `Lock colour ${n}`} pressed={p.locked} onClick={p.onLock}>
          {p.locked ? <LockIcon /> : <UnlockIcon />}
        </SwatchButton>
        <SwatchButton label={`Copy ${p.hex}`} onClick={p.onCopy}>
          <CopyIcon />
        </SwatchButton>
        <SwatchButton label={`Move colour ${n} left`} disabled={p.index === 0} onClick={() => p.onMove(p.index - 1)}>
          <LeftIcon className="rotate-90 sm:rotate-0" />
        </SwatchButton>
        <SwatchButton label={`Move colour ${n} right`} disabled={p.index === p.count - 1} onClick={() => p.onMove(p.index + 1)}>
          <RightIcon className="rotate-90 sm:rotate-0" />
        </SwatchButton>
        <SwatchButton label={`Remove colour ${n}`} disabled={!p.canRemove} onClick={p.onRemove}>
          <CloseIcon />
        </SwatchButton>
      </div>
      <div className="relative order-1 flex min-w-0 flex-col items-start sm:order-2 sm:items-center">
        <HexInput key={p.hex} hex={p.hex} index={n} onCommit={p.onHex} />
        <span className="text-sm opacity-80">{name}</span>
        <span className="tabular mt-0.5 hidden text-xs opacity-70 sm:block" title="Contrast of the label text on this colour">
          {formatRatio(ratio)}:1 text
        </span>
      </div>
      {p.locked && <span className="sr-only">Locked</span>}
    </li>
  );
}

function SwatchButton(props: { label: string; pressed?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={props.label}
      title={props.label}
      aria-pressed={props.pressed}
      disabled={props.disabled}
      onClick={props.onClick}
      className="grid size-9 place-items-center rounded-md hover:bg-current/15 focus-visible:ring-2 focus-visible:ring-current focus-visible:outline-none disabled:opacity-30 disabled:hover:bg-transparent aria-pressed:bg-current/20"
    >
      {props.children}
    </button>
  );
}

/** Editable hex label. Commits on Enter/blur; invalid input is flagged and never applied. */
function HexInput({ hex, index, onCommit }: { hex: string; index: number; onCommit: (hex: string) => void }) {
  const [draft, setDraft] = useState(hex.slice(1).toUpperCase());
  const errorId = useId();
  const valid = normalizeHex(draft) !== null;
  const commit = () => {
    const next = normalizeHex(draft);
    if (next && next !== hex) onCommit(next);
    else if (!next) setDraft(hex.slice(1).toUpperCase());
  };
  return (
    <div className="flex flex-col items-start sm:items-center">
      <label className="flex items-baseline font-mono text-xl font-semibold tracking-wide sm:text-2xl">
        <span aria-hidden="true" className="opacity-60">#</span>
        <span className="sr-only">Hex value of colour {index}</span>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value.replace(/^#/, '').slice(0, 7))}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            if (e.key === 'Escape') {
              setDraft(hex.slice(1).toUpperCase());
              (e.target as HTMLInputElement).blur();
            }
          }}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={!valid}
          aria-describedby={valid ? undefined : errorId}
          className="w-[7ch] rounded bg-transparent px-0.5 uppercase outline-none hover:bg-current/10 focus:bg-current/15 aria-invalid:ring-2 aria-invalid:ring-red-500"
        />
      </label>
      {!valid && (
        <span id={errorId} className="rounded bg-red-600 px-1.5 py-0.5 text-xs text-white">
          Use 3 or 6 hex digits
        </span>
      )}
    </div>
  );
}
