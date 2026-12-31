import type { MergeReport, Spot, SpotView } from '../engine/merge';
import type { Peer } from '../net/peer';
import type { Room } from '../net/room';
import { usePeer, whoClass } from './people';

export interface OpenReport {
  peer: Peer;
  report: MergeReport;
  spots: { spot: Spot; index: number; view: SpotView }[];
}

/** Two copies that reconnect at the same moment both write a report. Show it once. */
export function useReports(room: Room): OpenReport[] {
  const { peers } = room.getView();
  usePeer(peers[0]);
  usePeer(peers[1]);
  const found = new Map<string, OpenReport>();
  for (const peer of peers) {
    for (const report of peer.getView().reports) {
      const spots = report.spots.map((spot, index) => ({ spot, index, view: peer.viewSpot(report.key, index)! }));
      const other = found.get(report.key);
      // Settled in one place is settled.
      if (other) other.spots = other.spots.filter(({ index }) => spots[index]?.view.open);
      else found.set(report.key, { peer, report, spots: spots.filter(({ view }) => view.open) });
    }
  }
  return [...found.values()].sort((a, b) => b.report.time - a.report.time);
}

interface Props {
  reports: OpenReport[];
  onSettle: (key: string, index: number, keep: string | null) => void;
  onJump: (peer: Peer, view: SpotView) => void;
}

export function Checks({ reports, onSettle, onJump }: Props) {
  if (!reports.length) {
    return (
      <p className="max-w-prose text-muted">
        Change both texts while they are apart, then connect them. Letters always merge. If both of you wrote in the same place, it will be listed here.
      </p>
    );
  }
  return (
    <ol className="space-y-7">
      {reports.map(({ peer, report, spots }) => (
        <li key={report.key}>
          <h3 className="text-sm text-muted">
            Merged at {new Date(report.time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}:{' '}
            {report.shares.map(({ who, added, removed }, i) => (
              <span key={who}>
                {i > 0 && ', '}
                <span className={`name ${whoClass(who)}`}>{who}</span> +{added.toLocaleString('en')} −{removed.toLocaleString('en')}
              </span>
            ))}
          </h3>
          {spots.length === 0 && <p className="mt-1">Nothing to check.</p>}
          <ul className="divide-y divide-line">
            {spots.map(({ spot, index, view }) => {
              const names = [...new Set(spot.pieces.map((piece) => piece.who))];
              return (
                <li key={index} className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3">
                  <div className="min-w-0 flex-1 basis-80">
                    <p className="font-medium">
                      {spot.kind === 'both'
                        ? `${names.join(' and ')} wrote in the same place`
                        : `${names.join(' and ')} wrote inside text that ${spot.by} deleted`}
                    </p>
                    <p className="font-text break-words">
                      <span className="text-muted">{view.before}</span>
                      {view.pieces.map((piece, i) => (
                        <mark key={i} className={`tint text-ink ${whoClass(piece.who)}`}>{piece.text.length > 120 ? `${piece.text.slice(0, 120)}…` : piece.text}</mark>
                      ))}
                      <span className="text-muted">{view.after}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button className="btn btn-quiet" onClick={() => onJump(peer, view)}>Show in text</button>
                    {spot.kind === 'both' ? (
                      <>
                        {names.map((name) => (
                          <button key={name} className={`btn name ${whoClass(name)}`} onClick={() => onSettle(report.key, index, name)}>Keep {name}’s</button>
                        ))}
                        <button className="btn" onClick={() => onSettle(report.key, index, null)}>Keep both</button>
                      </>
                    ) : (
                      <>
                        <button className="btn" onClick={() => onSettle(report.key, index, '')}>Delete it too</button>
                        <button className="btn" onClick={() => onSettle(report.key, index, null)}>Keep it</button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ol>
  );
}

