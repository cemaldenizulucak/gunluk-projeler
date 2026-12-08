import { ALGORITHMS } from '../lib/algorithms';
import { formatCost, formatMs } from '../lib/format';
import { useLab } from '../lib/store';

/** Runs all four algorithms on the current board and lines up the numbers. */
export function CompareTable() {
  const comparison = useLab((s) => s.comparison);
  const compare = useLab((s) => s.compare);
  const fewest = comparison ? Math.min(...comparison.map((r) => r.visited.length)) : 0;

  return (
    <section aria-labelledby="compare-title" className="card">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 id="compare-title" className="font-semibold">
            Compare all algorithms
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Same board, same rules: who explores less, and who finds the cheapest path?</p>
        </div>
        <button className="btn shrink-0" onClick={compare}>
          {comparison ? 'Compare again' : 'Compare'}
        </button>
      </div>
      {comparison && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-1.5 pr-3 font-medium">Algorithm</th>
                <th className="py-1.5 pr-3 font-medium">Explored</th>
                <th className="py-1.5 pr-3 font-medium">Steps</th>
                <th className="py-1.5 pr-3 font-medium">Cost</th>
                <th className="py-1.5 font-medium">Time</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {comparison.map((r) => (
                <tr key={r.algorithm} className="border-t border-slate-200 dark:border-slate-800">
                  <th scope="row" className="py-1.5 pr-3 font-medium">
                    {ALGORITHMS[r.algorithm].name}
                  </th>
                  <td className="py-1.5 pr-3">
                    {r.visited.length}
                    {r.visited.length === fewest && <span className="tag ml-1.5">fewest</span>}
                  </td>
                  <td className="py-1.5 pr-3">{r.found ? r.path.length - 1 : '—'}</td>
                  <td className="py-1.5 pr-3">
                    {r.found ? formatCost(r.cost) : 'no path'}
                    {r.best && <span className="tag ml-1.5">cheapest</span>}
                  </td>
                  <td className="py-1.5">{formatMs(r.ms)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
