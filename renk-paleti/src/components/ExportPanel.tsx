import { useId, useMemo, useRef, useState } from 'react';
import { exportPalette, FORMAT_LABELS, FORMATS, type ExportFormat } from '../lib/export';
import { copyText } from '../hooks';
import { CopyIcon } from './Icons';

export function ExportPanel({ colors, notify }: { colors: string[]; notify: (msg: string) => void }) {
  const [format, setFormat] = useState<ExportFormat>('css');
  const code = useMemo(() => exportPalette(colors, format), [colors, format]);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const id = useId();

  const copy = async () => {
    if (await copyText(code)) {
      notify(`${FORMAT_LABELS[format]} copied`);
    } else {
      // Clipboard blocked (insecure context or permission): select the text so Ctrl+C works.
      areaRef.current?.focus();
      areaRef.current?.select();
      notify('Copy was blocked by the browser. The code is selected: press Ctrl+C.');
    }
  };

  return (
    <section className="card flex flex-col" aria-labelledby="export-title">
      <h2 id="export-title" className="mb-3 font-semibold">Export</h2>
      <div role="radiogroup" aria-label="Export format" className="mb-3 flex flex-wrap gap-1.5">
        {FORMATS.map((f) => (
          <label key={f} className="chip">
            <input type="radio" name={id} value={f} checked={format === f} onChange={() => setFormat(f)} className="sr-only" />
            {FORMAT_LABELS[f]}
          </label>
        ))}
      </div>
      <label htmlFor={`${id}-code`} className="sr-only">
        {FORMAT_LABELS[format]} code
      </label>
      <textarea
        id={`${id}-code`}
        ref={areaRef}
        readOnly
        value={code}
        rows={Math.min(12, code.split('\n').length + 1)}
        className="field min-h-32 flex-1 resize-y font-mono text-xs"
        spellCheck={false}
      />
      <button type="button" className="btn btn-primary mt-3 self-start" onClick={copy}>
        <CopyIcon /> Copy {FORMAT_LABELS[format]}
      </button>
    </section>
  );
}
