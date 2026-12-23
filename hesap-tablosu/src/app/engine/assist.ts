import { inSheet, parseRef, rectOf, type Rect } from './address';
import { FUNCTIONS } from './functions';
import { isFormula } from './sheet';
import { tokenize, type Token } from './tokenizer';

export const REF_COLORS = 6;

export interface FormulaPart {
  text: string;
  /** Set on references: the same number colours the text and the outline in the grid. */
  color?: number;
  rect?: Rect;
}

/** Splits formula text into plain parts and coloured references. The same cell always gets one colour. */
export function formulaParts(raw: string): FormulaPart[] {
  if (!isFormula(raw)) return raw ? [{ text: raw }] : [];
  const colors = new Map<string, number>();
  const parts: FormulaPart[] = [{ text: '=' }];
  const tokens = tokenize(raw.slice(1));
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const a = t.kind === 'ref' ? parseRef(t.text) : null;
    if (!a || !inSheet(a.r, a.c)) {
      const last = parts[parts.length - 1];
      if (last.rect) parts.push({ text: t.text });
      else last.text += t.text;
      continue;
    }
    const isRange = tokens[i + 1]?.text === ':' && tokens[i + 2]?.kind === 'ref';
    const b = isRange ? parseRef(tokens[i + 2].text)! : a;
    const text = isRange ? `${t.text}:${tokens[i + 2].text}` : t.text;
    if (isRange) i += 2;
    if (!inSheet(b.r, b.c)) {
      parts.push({ text });
      continue;
    }
    const rect = rectOf(a.r, a.c, b.r, b.c);
    const id = JSON.stringify(rect);
    if (!colors.has(id)) colors.set(id, colors.size % REF_COLORS);
    parts.push({ text, rect, color: colors.get(id) });
  }
  return parts;
}

/** True when a cell clicked now should be written into the formula instead of ending the edit. */
export function canPoint(text: string, caret: number): boolean {
  if (!text.startsWith('=') || caret < 1) return false;
  const tokens = tokenize(text.slice(1, caret)).filter((t) => t.kind !== 'space');
  const last = tokens[tokens.length - 1];
  return !last || (last.kind === 'op' && last.text !== ')' && last.text !== '%');
}

export interface Suggestion {
  name: string;
  args: string;
  help: string;
}

export interface Assist {
  suggestions: Suggestion[];
  /** Where the typed prefix starts, so that a suggestion can replace it. */
  from: number;
  /** The function the caret is inside, with the index of the current argument. */
  call: { name: string; args: string[]; active: number } | null;
}

const NO_ASSIST: Assist = { suggestions: [], from: 0, call: null };

export function assist(text: string, caret: number): Assist {
  if (!text.startsWith('=') || caret < 1) return NO_ASSIST;
  const tokens = tokenize(text.slice(1, caret));
  const last = tokens[tokens.length - 1];
  const typing = last?.kind === 'name' && !/^[\w.(]/.test(text.slice(caret));
  const suggestions = typing
    ? Object.entries(FUNCTIONS)
        .filter(([name]) => name.startsWith(last.text.toUpperCase()))
        .slice(0, 6)
        .map(([name, { args, help }]) => ({ name, args, help }))
    : [];
  return { suggestions, from: typing ? last.start + 1 : caret, call: enclosingCall(tokens) };
}

function enclosingCall(tokens: Token[]): Assist['call'] {
  const stack: { name: string; active: number }[] = [];
  let previous: Token | undefined;
  for (const t of tokens) {
    if (t.kind === 'space') continue;
    if (t.kind === 'op') {
      if (t.text === '(')
        stack.push({
          name: previous?.kind === 'name' ? previous.text.toUpperCase() : '',
          active: 0,
        });
      else if (t.text === ')') stack.pop();
      else if ((t.text === ',' || t.text === ';') && stack.length) stack[stack.length - 1].active++;
    }
    previous = t;
  }
  const inner = stack.filter((s) => Object.hasOwn(FUNCTIONS, s.name)).pop();
  if (!inner) return null;
  const args = FUNCTIONS[inner.name].args.split(', ').filter(Boolean);
  // In "number, …" the last entry repeats.
  return { name: inner.name, args, active: Math.min(inner.active, args.length - 1) };
}
