import { useFormContext, useWatch } from 'react-hook-form';
import { methodHasBody, type RequestDraft } from '../lib/types';

const TYPES = [
  { id: 'none', label: 'None' },
  { id: 'json', label: 'JSON' },
  { id: 'text', label: 'Text' },
] as const;

export function BodyEditor() {
  const { control, register, setValue, getValues, formState } = useFormContext<RequestDraft>();
  const [method, bodyType] = useWatch({ control, name: ['method', 'bodyType'] });
  const error = formState.errors.body?.message;

  const format = () => {
    try {
      setValue('body', JSON.stringify(JSON.parse(getValues('body')), null, 2), { shouldValidate: true });
    } catch {
      setValue('body', getValues('body'), { shouldValidate: true });
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-4">
        <fieldset className="flex items-center gap-3 text-sm">
          <legend className="sr-only">Body type</legend>
          {TYPES.map((t) => (
            <label key={t.id} className="flex items-center gap-1.5">
              <input type="radio" value={t.id} className="accent-teal-600" {...register('bodyType')} />
              {t.label}
            </label>
          ))}
        </fieldset>
        {bodyType === 'json' && (
          <button type="button" className="btn btn-ghost ml-auto px-2 py-1 text-xs" onClick={format}>
            Format JSON
          </button>
        )}
      </div>
      {!methodHasBody(method) && bodyType !== 'none' && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          {method} requests are sent without a body. Switch the method to POST, PUT or PATCH to send it.
        </p>
      )}
      {bodyType !== 'none' && (
        <>
          <textarea
            className="field min-h-40 font-mono text-xs leading-relaxed"
            aria-label="Request body"
            aria-invalid={error ? 'true' : 'false'}
            spellCheck={false}
            placeholder={bodyType === 'json' ? '{\n  "name": "value"\n}' : 'Plain text'}
            {...register('body')}
          />
          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
        </>
      )}
    </div>
  );
}
