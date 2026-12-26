import { useId, useState, type ReactNode } from 'react';
import { FUNCTIONS, parseFormula } from '../engine/formula';
import { MAX_CSV_LENGTH } from '../engine/csv';
import type { Field, Param } from '../engine/nodes';
import type { Table } from '../engine/values';

interface Props {
  field: Field;
  value: Param;
  /** The table that a column setting refers to, when it is known. */
  table: Table | undefined;
  onChange: (value: Param) => void;
}

function Labelled({ id, label, hint, children }: { id: string; label: string; hint?: string | undefined; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

export function FieldEditor({ field, value, table, onChange }: Props) {
  const id = useId();
  const hint = field.hint;
  const described = hint ? { 'aria-describedby': `${id}-hint` } : {};
  const wrap = (children: ReactNode) => (
    <Labelled id={id} label={field.label} hint={hint}>
      {children}
    </Labelled>
  );
  switch (field.kind) {
    case 'number':
      return wrap(<NumberInput id={id} value={Number(value)} step={field.step ?? 1} onChange={onChange} described={described} />);
    case 'text':
      return wrap(<input id={id} className="field" value={value} onChange={(event) => onChange(event.target.value)} {...described} />);
    case 'select':
      return wrap(
        <select id={id} className="field" value={value} onChange={(event) => onChange(event.target.value)} {...described}>
          {field.options.map(([option, label]) => (
            <option key={option} value={option}>
              {label}
            </option>
          ))}
        </select>,
      );
    case 'column': {
      const columns = table?.columns ?? [];
      return wrap(
        <select id={id} className="field" value={value} onChange={(event) => onChange(event.target.value)} {...described}>
          {value === '' && <option value="">{table ? 'Pick a column' : 'Connect a table first'}</option>}
          {value !== '' && !columns.includes(String(value)) && <option value={value}>{table ? `${value} (missing)` : value}</option>}
          {columns.map((column) => (
            <option key={column}>{column}</option>
          ))}
        </select>,
      );
    }
    case 'formula':
      return wrap(<FormulaInput id={id} value={String(value)} table={table} onChange={onChange} described={described} />);
    case 'csv':
      return wrap(<CsvInput id={id} value={String(value)} onChange={onChange} described={described} />);
  }
}

type Described = { 'aria-describedby'?: string };

/** Keeps half-typed text such as "-" or "1." while only passing on real numbers. */
function NumberInput({ id, value, step, onChange, described }: { id: string; value: number; step: number; onChange: (value: number) => void; described: Described }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      id={id}
      className="field"
      type="number"
      step={step}
      value={draft ?? value}
      onChange={(event) => {
        setDraft(event.target.value);
        const number = event.target.valueAsNumber;
        if (Number.isFinite(number)) onChange(number);
      }}
      onBlur={() => setDraft(null)}
      {...described}
    />
  );
}

function FormulaInput({ id, value, table, onChange, described }: { id: string; value: string; table: Table | undefined; onChange: (value: string) => void; described: Described }) {
  let problem: string | null = null;
  try {
    parseFormula(value);
  } catch (error) {
    problem = error instanceof Error ? error.message : null;
  }
  const insert = (text: string) => {
    const input = document.getElementById(id) as HTMLTextAreaElement | null;
    const at = input?.selectionStart ?? value.length;
    const end = input?.selectionEnd ?? at;
    onChange(value.slice(0, at) + text + value.slice(end));
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(at + text.length, at + text.length);
    });
  };
  return (
    <>
      <textarea id={id} className="field h-20 py-1.5 font-mono" spellCheck={false} value={value} aria-invalid={problem !== null} onChange={(event) => onChange(event.target.value)} {...described} />
      {problem && <p className="mt-1 text-sm text-bad">{problem}</p>}
      {table && (
        <div className="mt-1.5 flex flex-wrap gap-1" role="group" aria-label="Insert a column">
          {table.columns.map((column) => (
            <button key={column} type="button" className="chip" onClick={() => insert(/^[\p{L}_][\p{L}\p{N}_]*$/u.test(column) && !Object.hasOwn(FUNCTIONS, column) ? column : `[${column}]`)}>
              {column}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function CsvInput({ id, value, onChange, described }: { id: string; value: string; onChange: (value: string) => void; described: Described }) {
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <>
      <textarea id={id} className="field h-36 py-1.5 font-mono whitespace-pre" spellCheck={false} value={value} onChange={(event) => onChange(event.target.value)} {...described} />
      <label className="btn mt-1.5 has-focus-visible:outline-2">
        Open a CSV file
        <input
          type="file"
          accept=".csv,.tsv,.txt,text/csv"
          className="sr-only"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            if (file.size > MAX_CSV_LENGTH) return setProblem('This file is larger than 1 MB.');
            setProblem(null);
            onChange(await file.text());
          }}
        />
      </label>
      {problem && <p className="mt-1 text-sm text-bad">{problem}</p>}
    </>
  );
}
