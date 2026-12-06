interface Option<T extends string | number> {
  value: T;
  label: string;
}

interface Props<T extends string | number> {
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
}

/** A small radio group styled as a segmented control (native radios = keyboard support for free). */
export function Segmented<T extends string | number>({ label, value, options, onChange }: Props<T>) {
  return (
    <fieldset className="flex items-center gap-2">
      <legend className="sr-only">{label}</legend>
      <span aria-hidden className="text-xs font-medium text-slate-500 dark:text-slate-400">
        {label}
      </span>
      <div className="flex rounded-lg bg-slate-200 p-0.5 dark:bg-slate-800">
        {options.map((o) => (
          <label
            key={String(o.value)}
            className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-amber-400 ${
              o.value === value
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-600 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <input
              type="radio"
              className="sr-only"
              name={label}
              value={String(o.value)}
              checked={o.value === value}
              onChange={() => onChange(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
