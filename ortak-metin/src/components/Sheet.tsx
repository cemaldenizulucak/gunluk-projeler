import { memo } from 'react';
import type { PeerView } from '../net/peer';
import { whoClass } from './people';

type Part = { text: string; who: string | null } | { caret: string; site: string } | { target: true };

/** The coloured copy behind the text field: who wrote what, and where the others are. */
export const Copy = memo(function Copy({ segments, carets, target }: Pick<PeerView, 'segments' | 'carets'> & { target: number | null }) {
  const marks: { at: number; part: Part }[] = carets.map(({ at, who, site }) => ({ at, part: { caret: who, site } }));
  if (target !== null) marks.push({ at: target, part: { target: true } });
  marks.sort((a, b) => a.at - b.at);

  const parts: Part[] = [];
  let start = 0;
  for (const { text, who } of segments) {
    let from = 0;
    while (marks[0] && marks[0].at <= start + text.length) {
      const { at, part } = marks.shift()!;
      const cut = Math.max(from, at - start);
      parts.push({ text: text.slice(from, cut), who }, part);
      from = cut;
    }
    parts.push({ text: text.slice(from), who });
    start += text.length;
  }
  parts.push(...marks.map(({ part }) => part));

  return (
    <div className="copy" aria-hidden>
      {parts.map((part, i) => {
        if ('target' in part) return <span key={i} data-target />;
        if ('caret' in part) return <span key={part.site} className={`caret ${whoClass(part.caret)}`}><span>{part.caret}</span></span>;
        if (!part.text) return null;
        return part.who ? <span key={i} className={`tint ${whoClass(part.who)}`}>{part.text}</span> : part.text;
      })}
      {/* Without this, an empty last line would have no height. */}
      {'\u200b'}
    </div>
  );
});
