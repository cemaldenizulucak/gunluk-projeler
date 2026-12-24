import type { CompletionContext, CompletionResult } from '@codemirror/autocomplete';
import { SQLite, sql } from '@codemirror/lang-sql';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { setDiagnostics } from '@codemirror/lint';
import { Compartment, EditorSelection, Prec, StateField, type EditorState, type Extension } from '@codemirror/state';
import { Decoration, EditorView, keymap, type DecorationSet } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { basicSetup } from 'codemirror';
import { useEffect, useEffectEvent, useImperativeHandle, useRef, type Ref } from 'react';
import { identifier, splitStatements, statementAt, tokenize } from '../engine/tokenizer';
import type { Schema, SqlError } from '../engine/types';

export interface EditorHandle {
  insert(text: string): void;
  /** Adds text at the end, separated from what is there, and puts the cursor at its start or end. */
  append(text: string, cursor?: 'start' | 'end'): void;
  select(from: number, to: number): void;
  cursor(): number;
  selection(): { from: number; to: number } | undefined;
  focus(): void;
}

interface EditorProps {
  ref?: Ref<EditorHandle>;
  value: string;
  schema: Schema;
  error: SqlError | null;
  onChange(value: string): void;
  onRun(): void;
  onRunAll(): void;
}

const theme = EditorView.theme({
  '&': { height: '100%', backgroundColor: 'var(--panel)', color: 'var(--ink)', fontSize: '13.5px' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--font-mono, ui-monospace, monospace)', lineHeight: '1.6', fontVariantLigatures: 'none' },
  '.cm-content': { caretColor: 'var(--ink)' },
  '.cm-cursor': { borderLeftColor: 'var(--ink)' },
  '.cm-gutters': { backgroundColor: 'var(--panel)', color: 'var(--muted)', border: 'none' },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'transparent' },
  '.cm-line': { borderLeft: '3px solid transparent', paddingLeft: '8px' },
  '.cm-line.cm-current-statement': { borderLeftColor: 'var(--accent)' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': { backgroundColor: 'var(--accent-soft)' },
  '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': { backgroundColor: 'var(--accent-soft)' },
  '.cm-tooltip, .cm-panels': { backgroundColor: 'var(--panel)', color: 'var(--ink)', borderColor: 'var(--line)' },
  '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' },
});

const highlight = HighlightStyle.define([
  { tag: [tags.keyword, tags.operatorKeyword], color: 'var(--sql-keyword)', fontWeight: '600' },
  { tag: [tags.string, tags.special(tags.string)], color: 'var(--sql-string)' },
  { tag: [tags.number, tags.bool, tags.null], color: 'var(--sql-number)' },
  { tag: tags.comment, color: 'var(--muted)', fontStyle: 'italic' },
  { tag: tags.typeName, color: 'var(--sql-number)' },
]);

const statementLine = Decoration.line({ class: 'cm-current-statement' });

/** Marks the lines of the statement that Run would execute. */
const currentStatement = StateField.define<DecorationSet>({
  create: markStatement,
  update: (marks, transaction) => (transaction.docChanged || transaction.selection ? markStatement(transaction.state) : marks),
  provide: (field) => EditorView.decorations.from(field),
});

function markStatement(state: EditorState): DecorationSet {
  const statement = statementAt(splitStatements(state.doc.toString()), state.selection.main.head);
  if (!statement) return Decoration.none;
  const first = state.doc.lineAt(statement.from).number;
  const last = state.doc.lineAt(statement.to).number;
  return Decoration.set(Array.from({ length: last - first + 1 }, (_, i) => statementLine.range(state.doc.line(first + i).from)));
}

/**
 * The SQL package completes columns only after "table.". This adds plain column names, taken from the
 * tables the current statement mentions, even when FROM comes after the cursor.
 */
export function completeColumns(schema: Schema, context: CompletionContext): CompletionResult | null {
  const word = context.matchBefore(/[\p{L}_][\p{L}\p{N}_]*/u);
  if (!word || context.state.sliceDoc(word.from - 1, word.from) === '.') return null;
  const statement = statementAt(splitStatements(context.state.doc.toString()), context.pos);
  const mentioned = new Set(tokenize(statement?.sql ?? '').map((token) => token.text.replace(/^["`[]|["`\]]$/g, '').toLowerCase()));
  const columns = new Map<string, string>();
  for (const table of schema.tables) {
    if (!mentioned.has(table.name.toLowerCase())) continue;
    for (const column of table.columns) columns.set(column.name, columns.has(column.name) ? 'several tables' : table.name);
  }
  return {
    from: word.from,
    options: Array.from(columns, ([label, detail]) => ({ label, detail, apply: identifier(label), type: 'property', boost: 2 })),
    validFor: /^[\p{L}\p{N}_]*$/u,
  };
}

function language(schema: Schema): Extension {
  const support = sql({
    dialect: SQLite,
    upperCaseKeywords: true,
    schema: Object.fromEntries(schema.tables.map((table) => [table.name, table.columns.map((column) => column.name)])),
  });
  return [support, support.language.data.of({ autocomplete: (context: CompletionContext) => completeColumns(schema, context) })];
}

/** What must follow `text` so that a new statement can start. A semicolon after a comment needs its own line. */
function closingFor(text: string): string {
  const tokens = tokenize(text);
  const code = tokens.findLast((token) => token.kind !== 'comment');
  if (!code || code.text === ';') return '';
  return tokens.at(-1) === code ? ';' : '\n;';
}

export function Editor({ ref, value, schema, error, onChange, onRun, onRunAll }: EditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const languageSlot = useRef(new Compartment());
  const handleChange = useEffectEvent(onChange);
  const handleRun = useEffectEvent(onRun);
  const handleRunAll = useEffectEvent(onRunAll);
  const initial = useEffectEvent(() => ({ value, schema }));

  useEffect(() => {
    const start = initial();
    const editor = new EditorView({
      parent: host.current!,
      doc: start.value,
      extensions: [
        Prec.highest(
          keymap.of([
            { key: 'Mod-Enter', run: () => (handleRun(), true) },
            { key: 'Shift-Mod-Enter', run: () => (handleRunAll(), true) },
          ]),
        ),
        basicSetup,
        languageSlot.current.of(language(start.schema)),
        currentStatement,
        syntaxHighlighting(highlight),
        theme,
        EditorView.lineWrapping,
        // Tab is left alone on purpose, so keyboard users can leave the editor.
        EditorView.contentAttributes.of({ 'aria-label': 'SQL editor' }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) handleChange(update.state.doc.toString());
        }),
      ],
    });
    view.current = editor;
    return () => {
      editor.destroy();
      view.current = null;
    };
  }, []);

  // The text can also change from outside: another database, a history entry, a shared link.
  useEffect(() => {
    const editor = view.current;
    if (!editor || editor.state.doc.toString() === value) return;
    editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: value }, selection: EditorSelection.cursor(0), scrollIntoView: true });
  }, [value]);

  useEffect(() => {
    view.current?.dispatch({ effects: languageSlot.current.reconfigure(language(schema)) });
  }, [schema]);

  useEffect(() => {
    const editor = view.current;
    if (!editor) return;
    const length = editor.state.doc.length;
    const { from, to } = error ?? {};
    const marks = error && from !== undefined && to !== undefined && to <= length
      ? [{ from, to, severity: 'error' as const, message: error.suggestion ? `${error.message}. ${error.suggestion}` : error.message }]
      : [];
    editor.dispatch(setDiagnostics(editor.state, marks));
  }, [error]);

  useImperativeHandle(ref, () => ({
    insert(text) {
      const editor = view.current!;
      editor.dispatch(editor.state.replaceSelection(text));
      editor.focus();
    },
    append(text, cursor = 'start') {
      const editor = view.current!;
      const before = editor.state.doc.toString().trimEnd();
      const separator = before === '' ? '' : `${closingFor(before)}\n\n`;
      const start = before.length + separator.length;
      editor.dispatch({
        changes: { from: before.length, to: editor.state.doc.length, insert: `${separator}${text}\n` },
        selection: EditorSelection.cursor(cursor === 'start' ? start : start + text.length),
        effects: EditorView.scrollIntoView(start, { y: 'center' }),
      });
      editor.focus();
    },
    select(from, to) {
      const editor = view.current!;
      const end = editor.state.doc.length;
      editor.dispatch({ selection: EditorSelection.range(Math.min(from, end), Math.min(to, end)), scrollIntoView: true });
      editor.focus();
    },
    cursor: () => view.current?.state.selection.main.head ?? 0,
    selection() {
      const main = view.current?.state.selection.main;
      return main && !main.empty ? { from: main.from, to: main.to } : undefined;
    },
    focus: () => view.current?.focus(),
  }), []);

  return <div ref={host} className="h-full min-h-0 overflow-hidden" />;
}
