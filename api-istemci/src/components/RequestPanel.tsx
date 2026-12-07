import { useState } from 'react';
import { useFormContext, useWatch, type FieldErrors } from 'react-hook-form';
import { resolveRequest } from '../lib/request';
import { METHODS, type RequestDraft, type Variable } from '../lib/types';
import { paramsFromUrl, urlWithParams } from '../lib/url';
import { BodyEditor } from './BodyEditor';
import { CodePanel } from './CodePanel';
import { CurlImport } from './CurlImport';
import { KeyValueEditor } from './KeyValueEditor';
import { METHOD_COLOR } from './MethodBadge';
import { TabPanel, Tabs } from './Tabs';
import { VariablesEditor } from './VariablesEditor';

type Tab = 'params' | 'headers' | 'body' | 'variables' | 'code';

interface Props {
  vars: Variable[];
  onVarsChange: (vars: Variable[]) => void;
  sending: boolean;
  onSend: (draft: RequestDraft) => void;
  onCancel: () => void;
  importOpen: boolean;
  onImportOpenChange: (open: boolean) => void;
  onImport: (draft: RequestDraft) => void;
}

const Count = ({ n }: { n: number }) =>
  n > 0 ? <span className="tabular rounded-full bg-slate-200 px-1.5 text-[10px] leading-4 dark:bg-slate-700">{n}</span> : null;
const ErrorDot = () => <span className="size-1.5 rounded-full bg-rose-500" aria-label="has errors" />;

export function RequestPanel({ vars, onVarsChange, sending, onSend, onCancel, importOpen, onImportOpenChange, onImport }: Props) {
  const { control, register, handleSubmit, getValues, setValue, formState } = useFormContext<RequestDraft>();
  const [tab, setTab] = useState<Tab>('params');
  const values = useWatch({ control }) as RequestDraft;
  const errors = formState.errors;

  // Two-way sync between the URL bar and the params table.
  const syncParamsFromUrl = () => setValue('params', paramsFromUrl(getValues('url'), getValues('params')));
  const syncUrlFromParams = () =>
    setValue('url', urlWithParams(getValues('url'), getValues('params')), { shouldValidate: formState.isSubmitted });

  const onInvalid = (errs: FieldErrors<RequestDraft>) => {
    if (errs.url) return;
    if (errs.params) setTab('params');
    else if (errs.headers) setTab('headers');
    else if (errs.body) setTab('body');
  };
  const submit = handleSubmit(onSend, onInvalid);

  const enabled = (rows: RequestDraft['params'] | undefined) => (rows ?? []).filter((r) => r.enabled && r.key).length;

  return (
    <form
      className="card overflow-hidden"
      aria-label="Request"
      noValidate
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !importOpen) {
          e.preventDefault();
          void submit();
        }
      }}
    >
      {importOpen && <CurlImport onImport={onImport} onClose={() => onImportOpenChange(false)} />}

      <div className="flex flex-col gap-2 p-3 sm:flex-row">
        <div className="flex flex-1 gap-2">
          <select
            aria-label="Method"
            className={`field w-28 shrink-0 font-mono font-bold ${METHOD_COLOR[values.method]}`}
            {...register('method')}
          >
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <input
            className="field font-mono"
            aria-label="URL"
            aria-invalid={errors.url ? 'true' : 'false'}
            aria-describedby={errors.url ? 'url-error' : undefined}
            placeholder="https://api.example.com/items?page=1"
            autoComplete="off"
            spellCheck={false}
            {...register('url', { onChange: syncParamsFromUrl })}
          />
        </div>
        {sending ? (
          <button type="button" className="btn btn-ghost border border-slate-300 dark:border-slate-700" onClick={onCancel}>
            Cancel
          </button>
        ) : (
          <button type="submit" className="btn btn-primary min-w-24" title="Send (Ctrl+Enter)">
            Send <kbd className="hidden font-sans text-[10px] opacity-70 sm:inline">Ctrl ↵</kbd>
          </button>
        )}
      </div>
      {errors.url && (
        <p id="url-error" className="-mt-1 px-3 pb-2 text-xs text-rose-600 dark:text-rose-400">
          {errors.url.message}
        </p>
      )}

      <Tabs<Tab>
        label="Request parts"
        idPrefix="req"
        value={tab}
        onChange={setTab}
        items={[
          { id: 'params', label: 'Params', badge: errors.params ? <ErrorDot /> : <Count n={enabled(values.params)} /> },
          { id: 'headers', label: 'Headers', badge: errors.headers ? <ErrorDot /> : <Count n={enabled(values.headers)} /> },
          {
            id: 'body',
            label: 'Body',
            badge: errors.body ? <ErrorDot /> : values.bodyType !== 'none' && values.body ? <Count n={1} /> : null,
          },
          { id: 'variables', label: 'Variables', badge: <Count n={vars.filter((v) => v.key).length} /> },
          { id: 'code', label: 'Code' },
        ]}
      />
      <TabPanel idPrefix="req" id="params" active={tab === 'params'}>
        <KeyValueEditor name="params" noun="param" keyPlaceholder="name" valuePlaceholder="value" onEdit={syncUrlFromParams} />
      </TabPanel>
      <TabPanel idPrefix="req" id="headers" active={tab === 'headers'}>
        <KeyValueEditor name="headers" noun="header" keyPlaceholder="Authorization" valuePlaceholder="Bearer {{token}}" />
      </TabPanel>
      <TabPanel idPrefix="req" id="body" active={tab === 'body'}>
        <BodyEditor />
      </TabPanel>
      <TabPanel idPrefix="req" id="variables" active={tab === 'variables'}>
        <VariablesEditor vars={vars} onChange={onVarsChange} />
      </TabPanel>
      <TabPanel idPrefix="req" id="code" active={tab === 'code'}>
        <CodePanel request={resolveRequest(values, vars)} />
      </TabPanel>
    </form>
  );
}
