import { memo } from 'react';
import { tokenizeJson } from '../lib/format';

/** Larger bodies are shown as plain text: thousands of spans would slow the page down. */
const HIGHLIGHT_LIMIT = 200_000;

export const JsonView = memo(function JsonView({ text }: { text: string }) {
  if (text.length > HIGHLIGHT_LIMIT) return <>{text}</>;
  return (
    <>
      {tokenizeJson(text).map((t, i) =>
        t.type === 'space' ? (
          t.text
        ) : (
          <span key={i} className={`tok-${t.type}`}>
            {t.text}
          </span>
        ),
      )}
    </>
  );
});
