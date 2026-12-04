import { memo } from 'react';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface Props {
  source: string;
  onToggleTask?: (index: number) => void;
}

/**
 * Renders GitHub-flavoured Markdown. Raw HTML is not rendered and unsafe URLs
 * (javascript:, data:) are stripped by react-markdown, so note content cannot run scripts.
 */
export const Preview = memo(function Preview({ source, onToggleTask }: Props) {
  // Task checkboxes are rendered in document order, so a running counter maps each one back to its line.
  let taskIndex = 0;
  const components: Components = {
    a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
    input: ({ node: _node, type, checked, ...props }) => {
      if (type !== 'checkbox') return <input type={type} {...props} />;
      const index = taskIndex++;
      return (
        <input
          type="checkbox"
          checked={!!checked}
          disabled={!onToggleTask}
          onChange={() => onToggleTask?.(index)}
          aria-label={checked ? 'Mark task as not done' : 'Mark task as done'}
          className="mr-1.5 size-4 translate-y-0.5 accent-teal-600"
        />
      );
    },
  };

  if (!source.trim()) {
    return <p className="text-slate-400 italic dark:text-slate-500">Nothing to preview yet.</p>;
  }
  return (
    <div className="md-preview">
      <Markdown remarkPlugins={[remarkGfm]} components={components}>
        {source}
      </Markdown>
    </div>
  );
});
