import type { RefObject } from 'react';
import { Icon } from './Icon';

const TOPICS: [string, string][] = [
  ['When orders fill', 'A rule is checked when a bar closes. Its order fills at the open of the next bar, because that is the first price you could have had. Slippage moves this price against you.'],
  ['Stop loss and take profit', 'They are watched inside every bar. If a bar opens beyond the stop, the trade closes at that open, not at the stop. If one bar touches both, the stop counts, because the order of moves inside a bar is unknown.'],
  ['One trade at a time', 'While a trade is open, new opening signals are ignored. A trade that is still open at the end is closed at the last price.'],
  ['Highest and lowest', 'They look at the bars before the current one, so a close can be above the highest.'],
  ['Short trades', 'Borrowing fees are not included. If the loss uses up the account, the trade closes and the test goes on without money.'],
  ['Your own prices', 'Open a CSV file with date, open, high, low, close and, if you have it, volume. Times without a zone are read as UTC. The file stays in your browser.'],
  ['Chart', 'Drag to move. Pinch, or hold Ctrl and scroll, to zoom. With the chart selected, arrow keys move bar by bar, Shift makes the steps larger, and + and − zoom. Click the account chart to go to that date.'],
];

export function Help({ ref }: { ref: RefObject<HTMLDialogElement | null> }) {
  return (
    <dialog ref={ref} aria-labelledby="help-title" className="m-auto max-h-[85dvh] w-[min(40rem,calc(100vw-2rem))] overflow-auto rounded border border-edge bg-page p-6 text-ink backdrop:bg-black/50" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <div className="flex items-center justify-between">
        <h2 id="help-title" className="text-xl!">How the test works</h2>
        <form method="dialog"><button className="btn btn-quiet btn-icon" aria-label="Close"><Icon name="close" /></button></form>
      </div>
      <dl className="mt-4 space-y-4 text-sm leading-relaxed">
        {TOPICS.map(([term, text]) => <div key={term}><dt className="font-semibold">{term}</dt><dd className="mt-0.5 text-muted">{text}</dd></div>)}
      </dl>
      <p className="mt-5 border-t border-line pt-4 text-sm">A good result on old prices does not promise one on new prices. This is a study tool, not advice.</p>
    </dialog>
  );
}
