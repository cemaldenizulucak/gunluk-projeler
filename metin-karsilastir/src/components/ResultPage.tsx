import { useMemo } from 'react';
import { hunkKey, mergeLines, moveProblem } from '../engine/merge';
import { createPatch } from '../engine/patch';
import { splitLines, withEol } from '../engine/text';
import { download } from '../lib/files';
import { plural } from '../lib/words';
import { useApp } from '../state/context';

export function ResultPage() {
  const before = useApp((s) => s.old);
  const after = useApp((s) => s.new);
  const diff = useApp((s) => s.diff);
  const comparing = useApp((s) => s.comparing);
  const choices = useApp((s) => s.choices);
  const setPage = useApp((s) => s.setPage);
  const setActive = useApp((s) => s.setActive);
  const say = useApp((s) => s.say);

  const result = useMemo(
    () => (diff && !comparing ? mergeLines(splitLines(before.text), splitLines(after.text), diff.hunks, choices).join('\n') : ''),
    [before.text, after.text, diff, comparing, choices],
  );
  if (!diff || comparing) return <main className="flex flex-1 items-center justify-center" role="status">Comparing…</main>;

  const { hunks, moves } = diff;
  const open = hunks.filter((h) => !choices[hunkKey(h)]).length;
  const problems = moves.filter((move) => moveProblem(move, hunks, choices));
  const name = after.name.trim() || 'result.txt';

  const savePatch = () => {
    // Line endings are part of the old file, so the patch has to contain them.
    const patch = createPatch(before.name.trim() || 'old.txt', withEol(before.text, before.eol), withEol(result, after.eol));
    if (patch === '') say('The result is the same as the old text, so there is nothing to put in a patch.');
    else download(`${name}.patch`, patch);
  };

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2">
        <p className="mr-auto text-sm">
          <strong className="font-semibold">{plural(splitLines(result).length, 'line')}.</strong>{' '}
          {hunks.length === 0 ? 'There were no changes to choose from.'
            : open === 0 ? `All ${plural(hunks.length, 'change')} decided.`
            : `${plural(open, 'change')} not decided yet. The new version is used there.`}
        </p>
        <button type="button" className="btn" onClick={() => navigator.clipboard.writeText(result).then(() => say('Result copied.'), () => say('The browser did not allow copying. Select the text and copy it yourself.'))}>Copy</button>
        <button type="button" className="btn" onClick={() => download(name, withEol(result, after.eol))}>Save file</button>
        <button type="button" className="btn" onClick={savePatch}>Save as patch</button>
      </div>
      {problems.length > 0 && (
        <p className="border-b border-line bg-warn px-4 py-2 text-sm text-ink">
          {plural(problems.length, 'moved block is', 'moved blocks are')} missing or doubled.{' '}
          <button type="button" className="font-semibold underline underline-offset-2" onClick={() => { setActive(problems[0]!.from); setPage('compare'); }}>
            Go to change {problems[0]!.from + 1}
          </button>
        </p>
      )}
      <textarea className="code min-h-0 w-full flex-1 resize-none bg-page px-4 py-3 -outline-offset-2" aria-label="Merged result" readOnly spellCheck={false} value={result} />
    </main>
  );
}
