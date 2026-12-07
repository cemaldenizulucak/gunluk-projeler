import type { ResolvedRequest } from './types';

/** Quotes a string for a POSIX shell. */
export function shellQuote(text: string): string {
  if (/^[\w@%+=:,./-]+$/.test(text)) return text;
  return `'${text.replace(/'/g, `'\\''`)}'`;
}

export function toCurl(r: ResolvedRequest): string {
  const lines = [`curl${r.method === 'GET' ? '' : ` -X ${r.method}`} ${shellQuote(r.url)}`];
  for (const [k, v] of r.headers) lines.push(`-H ${shellQuote(`${k}: ${v}`)}`);
  if (r.body !== undefined) lines.push(`--data-raw ${shellQuote(r.body)}`);
  return lines.join(' \\\n  ');
}

export function toFetch(r: ResolvedRequest): string {
  const opts: string[] = [`  method: ${JSON.stringify(r.method)},`];
  if (r.headers.length) {
    const hs = r.headers.map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n');
    opts.push(`  headers: {\n${hs}\n  },`);
  }
  if (r.body !== undefined) {
    let bodyExpr = JSON.stringify(r.body);
    try {
      const parsed: unknown = JSON.parse(r.body);
      if (r.headers.some(([k, v]) => k.toLowerCase() === 'content-type' && v.includes('json'))) {
        bodyExpr = `JSON.stringify(${JSON.stringify(parsed, null, 2).replace(/\n/g, '\n  ')})`;
      }
    } catch {
      /* not JSON: send the text as it is */
    }
    opts.push(`  body: ${bodyExpr},`);
  }
  return `const res = await fetch(${JSON.stringify(r.url)}, {\n${opts.join('\n')}\n});\nconsole.log(res.status, await res.text());`;
}
