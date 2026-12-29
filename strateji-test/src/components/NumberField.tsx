import { useState } from 'react';

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  whole?: boolean;
  step?: number;
  className?: string;
  onCommit(value: number): void;
}

/** Commits on Enter, on leaving the field and on the arrow keys, so "5" on the way to "50" is never tested. */
export function NumberField({ label, value, min, max, whole = false, step = whole ? 1 : 0.1, className = 'w-16', onCommit }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const read = (text: string) => {
    const number = Number(text.trim().replace(',', '.'));
    return text.trim() === '' || !Number.isFinite(number) || (whole && !Number.isInteger(number)) ? null : number;
  };
  const typed = draft === null ? value : read(draft);
  const valid = typed !== null && typed >= min && typed <= max;
  const commit = (next: number | null) => {
    setDraft(null);
    if (next === null) return;
    const kept = Math.min(max, Math.max(min, next));
    if (kept !== value) onCommit(kept);
  };

  return (
    <input
      className={`field tabular-nums ${className}`}
      inputMode="decimal"
      autoComplete="off"
      aria-label={label}
      aria-invalid={!valid}
      title={`${label}: ${min.toLocaleString('en')} to ${max.toLocaleString('en')}`}
      value={draft ?? String(value)}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={() => draft !== null && commit(typed)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit(typed);
        else if (e.key === 'Escape') setDraft(null);
        else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          commit(Number(((typed ?? value) + (e.key === 'ArrowUp' ? step : -step)).toFixed(6)));
        }
      }}
    />
  );
}
