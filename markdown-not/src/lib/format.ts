// Pure text transforms used by the editor toolbar and shortcuts.

export type FormatKind = 'bold' | 'italic' | 'strike' | 'code' | 'link' | 'heading' | 'quote' | 'list' | 'task';

export interface EditResult {
  text: string;
  selStart: number;
  selEnd: number;
}

const WRAP: Partial<Record<FormatKind, [string, string, string]>> = {
  bold: ['**', '**', 'bold text'],
  italic: ['_', '_', 'italic text'],
  strike: ['~~', '~~', 'struck text'],
  code: ['`', '`', 'code'],
};

const PREFIX: Partial<Record<FormatKind, string>> = {
  heading: '## ',
  quote: '> ',
  list: '- ',
  task: '- [ ] ',
};

/**
 * Applies a Markdown format to the selected range and returns the new text and
 * selection. Wrapping formats toggle off when the selection is already wrapped;
 * line formats toggle on every selected line.
 */
export function applyFormat(text: string, start: number, end: number, kind: FormatKind): EditResult {
  const wrap = WRAP[kind];
  if (wrap) {
    const [open, close, placeholder] = wrap;
    const before = text.slice(0, start);
    const after = text.slice(end);
    if (before.endsWith(open) && after.startsWith(close)) {
      return {
        text: before.slice(0, -open.length) + text.slice(start, end) + after.slice(close.length),
        selStart: start - open.length,
        selEnd: end - open.length,
      };
    }
    const inner = text.slice(start, end) || placeholder;
    return { text: before + open + inner + close + after, selStart: start + open.length, selEnd: start + open.length + inner.length };
  }

  if (kind === 'link') {
    const label = text.slice(start, end) || 'link text';
    const url = 'https://';
    const insert = `[${label}](${url})`;
    const urlStart = start + label.length + 3;
    return { text: text.slice(0, start) + insert + text.slice(end), selStart: urlStart, selEnd: urlStart + url.length };
  }

  const prefix = PREFIX[kind]!;
  const lineStart = text.lastIndexOf('\n', start - 1) + 1;
  const nl = text.indexOf('\n', Math.max(end - (end > start && text[end - 1] === '\n' ? 1 : 0), start));
  const lineEnd = nl === -1 ? text.length : nl;
  const lines = text.slice(lineStart, lineEnd).split('\n');
  const allHave = lines.every((l) => l.startsWith(prefix));
  const changed = lines.map((l) => (allHave ? l.slice(prefix.length) : l.startsWith(prefix) ? l : prefix + l));
  const block = changed.join('\n');
  const delta = allHave ? -prefix.length : prefix.length;
  return {
    text: text.slice(0, lineStart) + block + text.slice(lineEnd),
    selStart: Math.max(lineStart, start + delta),
    selEnd: lineStart + block.length,
  };
}

/** Continues a list when Enter is pressed at the end of a list item. Returns null to let the browser handle it. */
export function continueList(text: string, caret: number): EditResult | null {
  const lineStart = text.lastIndexOf('\n', caret - 1) + 1;
  const line = text.slice(lineStart, caret);
  const m = /^(\s*)([-*+] \[[ xX]\] |[-*+] |(\d+)\. )(.*)$/.exec(line);
  if (!m) return null;
  const [, indent = '', marker = '', num, content = ''] = m;
  if (!content.trim()) {
    // Empty item: end the list instead of adding another bullet.
    const next = text.slice(0, lineStart) + text.slice(caret);
    return { text: next, selStart: lineStart, selEnd: lineStart };
  }
  const nextMarker = num ? `${Number(num) + 1}. ` : marker.replace(/\[[xX]\]/, '[ ]');
  const insert = `\n${indent}${nextMarker}`;
  const pos = caret + insert.length;
  return { text: text.slice(0, caret) + insert + text.slice(caret), selStart: pos, selEnd: pos };
}

/** Flips the n-th task checkbox (0-based) in the Markdown source, ignoring code blocks. */
export function toggleTask(text: string, index: number): string {
  let i = -1;
  let inFence = false;
  return text
    .split('\n')
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
      if (inFence) return line;
      const m = /^(\s*[-*+]\s+\[)([ xX])(\])/.exec(line);
      if (!m) return line;
      i++;
      if (i !== index) return line;
      return m[1] + (m[2] === ' ' ? 'x' : ' ') + m[3] + line.slice(m[0].length);
    })
    .join('\n');
}
