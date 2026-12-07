import { useState } from 'react';
import { toCurl, toFetch } from '../lib/snippets';
import type { ResolvedRequest } from '../lib/types';
import { CopyButton } from './CopyButton';

/** The current request as a cURL command or a fetch() call, with variables filled in. */
export function CodePanel({ request }: { request: ResolvedRequest }) {
  const [lang, setLang] = useState<'curl' | 'fetch'>('curl');
  const code = lang === 'curl' ? toCurl(request) : toFetch(request);
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div role="radiogroup" aria-label="Snippet language" className="inline-flex rounded-md bg-slate-100 p-0.5 dark:bg-slate-800">
          {(['curl', 'fetch'] as const).map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={lang === l}
              onClick={() => setLang(l)}
              className={`rounded px-2.5 py-1 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                lang === l ? 'bg-white shadow-sm dark:bg-slate-950' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {l === 'curl' ? 'cURL' : 'JavaScript fetch'}
            </button>
          ))}
        </div>
        <CopyButton text={code} label="Copy code" />
      </div>
      <pre
        className="max-h-72 overflow-auto rounded-md bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-100"
        aria-label="Code snippet"
      >
        {code}
      </pre>
    </div>
  );
}
