import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { parseUsername } from '../lib/username';
import { SearchIcon } from './Icons';

interface Props {
  initial?: string;
  size?: 'lg' | 'sm';
  /** Bind the "/" key to focus this field (only one form on the page should do this). */
  shortcut?: boolean;
}

export function SearchForm({ initial = '', size = 'sm', shortcut = false }: Props) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const errorId = useId();

  useEffect(() => setValue(initial), [initial]);

  useEffect(() => {
    if (!shortcut) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shortcut]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const check = parseUsername(value);
    if (!check.ok) {
      setError(check.error);
      input.current?.focus();
      return;
    }
    setError(null);
    navigate(`/u/${check.value}`);
  };

  const lg = size === 'lg';
  return (
    <form role="search" onSubmit={submit} noValidate className="w-full">
      <div className="flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">GitHub username</span>
          <SearchIcon className={`pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400 ${lg ? 'size-5' : 'size-4'}`} />
          <input
            ref={input}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              if (error) setError(null);
            }}
            placeholder={lg ? 'Username, @handle or github.com/… link' : 'Search a user…'}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className={`field pl-9 ${lg ? 'py-3 pl-10 text-base' : ''}`}
          />
          {shortcut && (
            <kbd className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 rounded border border-slate-300 px-1.5 text-xs text-slate-400 sm:block dark:border-slate-700">
              /
            </kbd>
          )}
        </label>
        <button type="submit" className={`btn btn-primary ${lg ? 'px-5 text-base' : ''}`}>
          Search
        </button>
      </div>
      {error && (
        <p id={errorId} role="alert" className="mt-2 text-sm text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
    </form>
  );
}
