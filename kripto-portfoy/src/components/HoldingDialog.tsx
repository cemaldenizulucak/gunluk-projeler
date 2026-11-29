import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useCoinSearch, useMarkets } from '../hooks/useMarketData';
import { parseAmount } from '../lib/portfolio';
import { CURRENCIES, type Currency, type Holding, type SearchCoin } from '../lib/types';
import { CoinIcon } from './CoinIcon';

interface Props {
  open: boolean;
  editing: Holding | null; // null = add a new buy
  currency: Currency;
  onSave: (h: Holding) => void;
  onClose: () => void;
}

const field =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30 dark:border-slate-700 dark:bg-slate-800';

type Picked = Pick<Holding, 'coinId' | 'name' | 'symbol' | 'image'>;

/** Add / edit form in a native <dialog>: focus trap, Esc to close and a backdrop for free. */
export function HoldingDialog({ open, editing, currency, onSave, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal?.() ?? d.setAttribute('open', '');
    if (!open && d.open) d.close?.() ?? d.removeAttribute('open');
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="dialog-title"
      className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-2xl bg-white p-0 text-slate-900 shadow-2xl dark:bg-slate-900 dark:text-slate-100"
    >
      {open && <HoldingForm key={editing?.coinId ?? 'new'} editing={editing} currency={currency} onSave={onSave} onClose={onClose} />}
    </dialog>
  );
}

function HoldingForm({ editing, currency, onSave, onClose }: Omit<Props, 'open'>) {
  const [picked, setPicked] = useState<Picked | null>(editing);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [amountText, setAmountText] = useState(editing ? String(editing.amount) : '');
  const [priceText, setPriceText] = useState(editing ? String(editing.buyPrice) : '');
  const [buyCurrency, setBuyCurrency] = useState<Currency>(editing?.buyCurrency ?? currency);
  const [error, setError] = useState('');
  const listId = useId();

  const search = useCoinSearch(picked ? '' : query);
  const results: SearchCoin[] = search.data ?? [];
  const live = useMarkets(picked ? [picked.coinId] : [], buyCurrency);
  const livePrice = live.data?.[0]?.current_price;

  function choose(c: SearchCoin) {
    setPicked({ coinId: c.id, name: c.name, symbol: c.symbol.toLowerCase(), image: c.thumb?.startsWith('https://') ? c.thumb.replace('/thumb/', '/small/') : undefined });
    setQuery('');
    setError('');
  }

  function onSearchKey(e: KeyboardEvent<HTMLInputElement>) {
    if (!results.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => (a + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (a - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const c = results[active];
      if (c) choose(c);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!picked) return setError('Pick a coin from the search results.');
    const amount = parseAmount(amountText);
    if (amount === null || amount <= 0) return setError('Amount must be a number greater than 0.');
    const buyPrice = priceText.trim() === '' && livePrice ? livePrice : parseAmount(priceText);
    if (buyPrice === null || buyPrice < 0) return setError('Buy price must be a number (0 or more).');
    onSave({ ...picked, image: picked.image ?? live.data?.[0]?.image, amount, buyPrice, buyCurrency });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 p-6">
      <h2 id="dialog-title" className="text-lg font-bold">
        {editing ? `Edit ${editing.name}` : 'Add a coin'}
      </h2>

      {picked ? (
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <CoinIcon src={picked.image ?? live.data?.[0]?.image} symbol={picked.symbol} />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{picked.name}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{picked.symbol.toUpperCase()}</p>
          </div>
          {!editing && (
            <button type="button" onClick={() => setPicked(null)} className="text-sm font-medium text-brand-600 hover:underline dark:text-brand-400">
              Change
            </button>
          )}
        </div>
      ) : (
        <div className="relative">
          <label className="text-sm font-medium">
            Coin
            <input
              role="combobox"
              aria-expanded={results.length > 0}
              aria-controls={listId}
              aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
              aria-autocomplete="list"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onSearchKey}
              placeholder="Search: bitcoin, eth, sol…"
              autoComplete="off"
              autoFocus
              className={field}
            />
          </label>
          {query.trim().length >= 2 && (
            <ul id={listId} role="listbox" aria-label="Search results" className="mt-2 max-h-64 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700">
              {search.isFetching && results.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">Searching…</li>}
              {search.isError && <li className="px-3 py-2 text-sm text-rose-600">Search failed. Check your connection and try again.</li>}
              {search.isSuccess && results.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">No coin found for “{query.trim()}”.</li>}
              {results.map((c, i) => (
                <li
                  key={c.id}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(c)}
                  onMouseEnter={() => setActive(i)}
                  className={`flex cursor-pointer items-center gap-2 px-3 py-2 text-sm ${i === active ? 'bg-brand-500/15' : ''}`}
                >
                  <CoinIcon src={c.thumb?.startsWith('https://') ? c.thumb : undefined} symbol={c.symbol} size={20} />
                  <span className="font-medium">{c.name}</span>
                  <span className="text-slate-500">{c.symbol.toUpperCase()}</span>
                  {c.market_cap_rank && <span className="ml-auto text-xs text-slate-400">#{c.market_cap_rank}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm font-medium">
          Amount
          <input value={amountText} onChange={(e) => setAmountText(e.target.value)} inputMode="decimal" placeholder="0.5" autoComplete="off" className={field} />
        </label>
        <div className="text-sm font-medium">
          <label htmlFor="buy-price">Buy price (per coin)</label>
          <div className="mt-1 flex">
            <input
              id="buy-price"
              value={priceText}
              onChange={(e) => setPriceText(e.target.value)}
              inputMode="decimal"
              placeholder={livePrice ? String(livePrice) : '0'}
              autoComplete="off"
              className={`${field.replace("mt-1 ", "")} rounded-r-none`}
            />
            <select aria-label="Buy currency" value={buyCurrency} onChange={(e) => setBuyCurrency(e.target.value as Currency)} className="rounded-r-lg border border-l-0 border-slate-300 bg-slate-50 px-2 text-sm dark:border-slate-700 dark:bg-slate-800">
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c.toUpperCase()}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
      {picked && livePrice !== undefined && (
        <p className="-mt-2 text-xs text-slate-500 dark:text-slate-400">
          Now: {livePrice} {buyCurrency.toUpperCase()} ·{' '}
          <button type="button" onClick={() => setPriceText(String(livePrice))} className="font-medium text-brand-600 hover:underline dark:text-brand-400">
            use current price
          </button>
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </p>
      )}
      {!editing && <p className="text-xs text-slate-500 dark:text-slate-400">Adding a coin you already own merges both buys at the average price.</p>}

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800">
          Cancel
        </button>
        <button type="submit" className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-brand-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500">
          Save
        </button>
      </div>
    </form>
  );
}
