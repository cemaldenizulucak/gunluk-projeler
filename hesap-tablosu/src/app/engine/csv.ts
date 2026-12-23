/** Parses CSV or tab-separated text, with quoted fields, doubled quotes and line breaks inside quotes. */
export function parseTable(text: string, separator: ',' | ';' | '\t'): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (source[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"' && field === '') quoted = true;
    else if (ch === separator) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i++;
      rows.push([...row, field]);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) rows.push([...row, field]);
  return rows;
}

/** Comma, semicolon (common in Europe) or tab: whichever the first line uses most outside quotes. */
export function detectSeparator(text: string): ',' | ';' | '\t' {
  const line = (text.split(/\r?\n/, 1)[0] ?? '').replace(/"[^"]*"/g, '');
  const count = (s: string): number => line.split(s).length;
  return count('\t') > 1 && count('\t') >= count(',') ? '\t' : count(';') > count(',') ? ';' : ',';
}

export function toTable(rows: string[][], separator: ',' | '\t'): string {
  const quote = (s: string): string =>
    s.includes(separator) || /["\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  return rows.map((row) => row.map(quote).join(separator)).join('\n');
}
