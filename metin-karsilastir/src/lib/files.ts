import { decode } from '../engine/text';
import type { State, Side } from '../state/store';

/** Opens one file into the given side, or two files as the old and the new text. */
export async function openFiles(files: File[], side: Side, state: State) {
  const results = await Promise.all(
    files.slice(0, 2).map(async (file) => {
      try {
        return decode(file.name, new Uint8Array(await file.arrayBuffer()));
      } catch {
        return { error: `${file.name} could not be read.` };
      }
    }),
  );
  const problems = results.flatMap((r) => ('error' in r ? [r.error] : r.note ? [r.note] : []));
  if (files.length > 2) problems.push('Only the first two files were opened.');
  state.say(problems.join(' ') || null);

  const docs = results.flatMap((r) => ('doc' in r ? [r.doc] : []));
  if (docs.length === 2) state.setDocs(docs[0]!, docs[1]!);
  else if (docs.length === 1 && results.length === 1) state.setDoc(side, docs[0]!);
}

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
