import { useEffect, useRef, useState } from 'react';
import { CurlParseError, parseCurl } from '../lib/curlImport';
import type { RequestDraft } from '../lib/types';

interface Props {
  onImport: (draft: RequestDraft) => void;
  onClose: () => void;
}

export function CurlImport({ onImport, onClose }: Props) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => ref.current?.focus(), []);

  const submit = () => {
    try {
      onImport(parseCurl(text));
    } catch (e) {
      setError(e instanceof CurlParseError ? e.message : 'Could not read this command.');
    }
  };

  return (
    <section
      aria-label="Import cURL"
      className="space-y-2 border-b border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/40"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          submit();
        }
      }}
    >
      <label htmlFor="curl-input" className="text-sm font-medium">
        Paste a cURL command <span className="font-normal text-slate-500">(for example from your browser's dev tools: Copy as cURL)</span>
      </label>
      <textarea
        id="curl-input"
        ref={ref}
        className="field min-h-24 font-mono text-xs"
        aria-invalid={error ? 'true' : 'false'}
        spellCheck={false}
        placeholder={`curl -X POST https://api.example.com/items \\\n  -H 'Content-Type: application/json' \\\n  -d '{"name":"pen"}'`}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setError(null);
        }}
      />
      {error && (
        <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" className="btn btn-primary" onClick={submit} disabled={!text.trim()}>
          Import
        </button>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Cancel
        </button>
      </div>
    </section>
  );
}
