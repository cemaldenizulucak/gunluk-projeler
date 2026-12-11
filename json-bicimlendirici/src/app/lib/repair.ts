/**
 * Turns "almost JSON" (JS object literals, JSON5-ish config, Python dict
 * output) into strict JSON with a single left-to-right pass.
 * It never guesses structure: it only fixes token-level problems and lists
 * every kind of change it made, so the user can see what happened.
 */

export interface RepairResult {
  text: string;
  changes: string[];
}

const LITERALS: Record<string, string> = {
  True: 'true',
  False: 'false',
  None: 'null',
  undefined: 'null',
  NaN: 'null',
  Infinity: 'null',
};

export function repairJson(input: string): RepairResult {
  const changes = new Set<string>();
  let out = '';
  let i = 0;
  const src = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  if (src !== input) changes.add('Removed byte order mark');

  const nextSignificant = (from: number): string | undefined => {
    let j = from;
    while (j < src.length) {
      const c = src[j];
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r') j++;
      else if (c === '/' && src[j + 1] === '/') {
        const nl = src.indexOf('\n', j);
        j = nl === -1 ? src.length : nl;
      } else if (c === '/' && src[j + 1] === '*') {
        const end = src.indexOf('*/', j + 2);
        j = end === -1 ? src.length : end + 2;
      } else return c;
    }
    return undefined;
  };

  const readString = (quote: string): string => {
    // i is on the opening quote. Returns the strict JSON string.
    i++;
    let body = '';
    while (i < src.length && src[i] !== quote) {
      const c = src[i];
      if (c === '\\') {
        const esc = src[i + 1];
        if (quote === "'" && esc === "'") body += "'";
        else body += c + (esc ?? '');
        i += 2;
        continue;
      }
      if (c === '"' && quote === "'") body += '\\"';
      else if (c === '\n') {
        body += '\\n';
        changes.add('Escaped line breaks inside strings');
      } else if (c === '\r') body += '\\r';
      else if (c === '\t') body += '\\t';
      else body += c;
      i++;
    }
    i++; // closing quote (or end of input)
    return `"${body}"`;
  };

  while (i < src.length) {
    const c = src[i];
    if (c === '"' || c === "'") {
      if (c === "'") changes.add('Converted single quotes to double quotes');
      out += readString(c);
    } else if (c === '/' && src[i + 1] === '/') {
      const nl = src.indexOf('\n', i);
      i = nl === -1 ? src.length : nl;
      changes.add('Removed comments');
    } else if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      i = end === -1 ? src.length : end + 2;
      changes.add('Removed comments');
    } else if (c === ',') {
      const next = nextSignificant(i + 1);
      if (next === '}' || next === ']' || next === undefined) changes.add('Removed trailing commas');
      else out += c;
      i++;
    } else if (/[A-Za-z_$]/.test(c)) {
      let j = i;
      while (j < src.length && /[\w$]/.test(src[j])) j++;
      const word = src.slice(i, j);
      if (nextSignificant(j) === ':') {
        out += JSON.stringify(word);
        changes.add('Quoted property names');
      } else if (word in LITERALS) {
        out += LITERALS[word];
        changes.add(`Replaced ${word} with ${LITERALS[word]}`);
      } else out += word;
      i = j;
    } else {
      out += c;
      i++;
    }
  }
  return { text: out, changes: [...changes] };
}
