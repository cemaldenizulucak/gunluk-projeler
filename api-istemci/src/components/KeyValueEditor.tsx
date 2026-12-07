import { useFieldArray, useFormContext } from 'react-hook-form';
import { emptyRow, type RequestDraft } from '../lib/types';

interface Props {
  name: 'params' | 'headers';
  /** Called after any change, e.g. to keep the URL in sync with the params. */
  onEdit?: () => void;
  noun: string;
  keyPlaceholder: string;
  valuePlaceholder: string;
}

/** Editable list of name/value rows with an on/off switch per row (React Hook Form field array). */
export function KeyValueEditor({ name, onEdit, noun, keyPlaceholder, valuePlaceholder }: Props) {
  const { control, register, formState } = useFormContext<RequestDraft>();
  const { fields, append, remove } = useFieldArray({ control, name });
  const errors = formState.errors[name];

  return (
    <div className="space-y-2">
      {fields.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">No {noun}s yet.</p>}
      {fields.map((field, i) => {
        const keyError = errors?.[i]?.key?.message;
        return (
          <div key={field.id}>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                className="size-4 shrink-0 accent-teal-600"
                aria-label={`Use ${noun} ${i + 1}`}
                {...register(`${name}.${i}.enabled`, { onChange: onEdit })}
              />
              <input
                className="field font-mono"
                placeholder={keyPlaceholder}
                aria-label={`${capitalize(noun)} ${i + 1} name`}
                aria-invalid={keyError ? 'true' : 'false'}
                autoComplete="off"
                spellCheck={false}
                {...register(`${name}.${i}.key`, { onChange: onEdit })}
              />
              <input
                className="field font-mono"
                placeholder={valuePlaceholder}
                aria-label={`${capitalize(noun)} ${i + 1} value`}
                autoComplete="off"
                spellCheck={false}
                {...register(`${name}.${i}.value`, { onChange: onEdit })}
              />
              <button
                type="button"
                className="btn btn-ghost px-2"
                aria-label={`Remove ${noun} ${i + 1}`}
                onClick={() => {
                  remove(i);
                  onEdit?.();
                }}
              >
                ✕
              </button>
            </div>
            {keyError && <p className="mt-1 pl-6 text-xs text-rose-600 dark:text-rose-400">{keyError}</p>}
          </div>
        );
      })}
      <button type="button" className="btn btn-ghost -ml-2" onClick={() => append(emptyRow())}>
        + Add {noun}
      </button>
    </div>
  );
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
