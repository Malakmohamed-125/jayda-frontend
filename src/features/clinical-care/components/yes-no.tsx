import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils/cn';

/** Accessible yes/no (optionally unknown) radio group, as on the paper questionnaires. */
export function YesNo({
  label,
  value,
  onChange,
  allowUnknown = false,
  invalid = false,
  name,
}: {
  label: string;
  value: boolean | null | undefined;
  onChange: (value: boolean | null) => void;
  allowUnknown?: boolean;
  invalid?: boolean;
  name?: string;
}) {
  const { t } = useTranslation();
  const id = useId();
  const options: { key: 'yes' | 'no' | 'unknown'; v: boolean | null }[] = [
    { key: 'yes', v: true },
    { key: 'no', v: false },
    ...(allowUnknown ? [{ key: 'unknown' as const, v: null }] : []),
  ];
  return (
    <fieldset
      className={cn(
        'flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2',
        invalid ? 'border-red-400 bg-red-50' : 'border-slate-200',
      )}
      aria-invalid={invalid || undefined}
      data-testid={name ? `yesno-${name}` : undefined}
    >
      <legend className="sr-only">{label}</legend>
      <span aria-hidden="true" className="text-sm">
        {label}
      </span>
      <span className="flex gap-3">
        {options.map((o) => (
          <label key={o.key} className="flex items-center gap-1 text-sm">
            <input
              type="radio"
              name={`${id}-${name ?? 'yn'}`}
              checked={value === o.v}
              onChange={() => onChange(o.v)}
              className="size-4 accent-sky-700"
            />
            {t(`clinical.common.${o.key}`)}
          </label>
        ))}
      </span>
    </fieldset>
  );
}
