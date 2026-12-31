import type { Room } from '../net/room';
import { Icon } from './Icon';
import { plural, usePeer } from './people';

/** The band between the two copies: are they connected, and what does each one miss? */
export function Seam({ room }: { room: Room }) {
  const [ada, ben] = room.getView().peers;
  const a = usePeer(ada);
  const b = usePeer(ben);
  const [forBen, forAda] = room.gap();
  const joined = a.online && b.online;
  const same = !forBen && !forAda;

  const toggle = () => {
    ada.setOnline(!joined);
    ben.setOnline(!joined);
  };

  return (
    <section aria-label="Connection" className="on-band flex flex-wrap items-center justify-center gap-x-5 gap-y-3 bg-band px-4 py-4 lg:flex-col lg:flex-nowrap lg:justify-start lg:py-6">
      <svg viewBox="0 0 160 40" className="h-10 w-40 overflow-hidden" aria-hidden>
        <g className="wire" style={{ transform: a.online ? 'none' : 'translateX(-34px)' }}>
          <path d="M-40 20H66" stroke="var(--ada)" strokeWidth="5" />
          <path d="M64 8h10a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6H64z" fill="var(--ada)" />
        </g>
        <g className="wire" style={{ transform: b.online ? 'none' : 'translateX(34px)' }}>
          <path d="M94 20h106" stroke="var(--ben)" strokeWidth="5" />
          <path d="M96 8H86a6 6 0 0 0-6 6v12a6 6 0 0 0 6 6h10z" fill="var(--ben)" />
        </g>
      </svg>
      <div role="status" className="text-center text-sm">
        <p className="text-base font-bold">{same ? 'Same text' : joined ? 'On the way' : 'Texts differ'}</p>
        {forBen > 0 && <p>{plural(forBen, 'change')} for Ben →</p>}
        {forAda > 0 && <p>← {plural(forAda, 'change')} for Ada</p>}
        {same && <p>{joined ? 'Connected' : 'Not connected'}</p>}
      </div>
      <button className="btn btn-strong" onClick={toggle}>{joined ? 'Disconnect both' : 'Connect both'}</button>
      <label className="flex items-center gap-2 text-sm lg:mt-auto lg:flex-col lg:items-stretch lg:gap-1">
        Delivery
        <select className="field" onChange={(event) => room.setDelay(Number(event.target.value))}>
          <option value="0">At once</option>
          <option value="1000">After 1 second</option>
          <option value="3000">After 3 seconds</option>
        </select>
      </label>
      <a className="btn btn-quiet px-1" href="#guest" target="_blank" rel="noopener">
        <Icon name="window" /> Add a window
      </a>
    </section>
  );
}
