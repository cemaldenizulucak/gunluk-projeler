import { useEffect, useRef } from 'react';

const KEYS = [
  ['J or N', 'Next change'],
  ['K or P', 'Previous change'],
  ['1', 'Keep old'],
  ['2', 'Keep new'],
  ['3', 'Keep both, old first'],
  ['0', 'Take the choice back'],
  ['Ctrl Z, Ctrl Y', 'Undo and redo a choice'],
];

export function Help({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="help-title"
      className="m-auto w-[30rem] max-w-[calc(100vw-2rem)] rounded-lg border border-edge bg-page p-6 text-ink backdrop:bg-black/50"
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <h2 id="help-title" className="text-xl font-semibold">Compare, choose, save</h2>
      <p className="mt-2">Go through the changes and keep the old version, the new one or both. The Result page shows the text your choices make. Where you choose nothing, the new version is used.</p>
      <p className="mt-2">Violet lines were not changed, only moved. Keep the same version at both places, or the block is lost or doubled.</p>
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 text-sm">
        {KEYS.map(([key, what]) => (
          <div key={key} className="contents"><dt className="font-semibold">{key}</dt><dd>{what}</dd></div>
        ))}
      </dl>
      <button type="button" className="btn mt-5" onClick={onClose}>Close</button>
    </dialog>
  );
}
