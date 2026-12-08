import { useTranslation } from 'react-i18next';
import { FormField } from '@/components/forms/form-field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { labelOf } from '../utils/display';
import type { FieldDef } from '../utils/form-template';
import { useFieldErrorText } from '../utils/form-errors';

/** Renders one template field from its uiSchema widget. Values keep their JSON type. */
export function TemplateField({
  name,
  def,
  value,
  required,
  error,
  disabled,
  onChange,
}: {
  name: string;
  def: FieldDef;
  value: unknown;
  required: boolean;
  error: string | undefined;
  disabled: boolean;
  onChange: (value: unknown) => void;
}) {
  const { i18n } = useTranslation();
  const errorText = useFieldErrorText();
  const label = labelOf(def, i18n.language);
  const message = errorText(error);
  switch (def.widget) {
    case 'radio':
    case 'yesno':
      return (
        <fieldset
          className={`space-y-1 rounded-md border px-3 py-2 ${error ? 'border-red-400 bg-red-50' : 'border-slate-200'}`}
          data-testid={`field-${name}`}
          aria-invalid={error ? true : undefined}
        >
          <legend className="px-1 text-sm font-medium">
            {label}
            {required ? (
              <span aria-hidden="true" className="text-red-600">
                {' '}
                *
              </span>
            ) : null}
          </legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {(def.options ?? []).map((o) => (
              <label key={String(o.value)} className="flex items-center gap-1 text-sm">
                <input
                  type="radio"
                  name={name}
                  disabled={disabled}
                  checked={value === o.value}
                  onChange={() => onChange(o.value)}
                  className="size-4 accent-sky-700"
                />
                {labelOf(o, i18n.language)}
              </label>
            ))}
          </div>
          {message ? <p className="text-xs text-red-700">{message}</p> : null}
        </fieldset>
      );
    case 'checkbox':
      return (
        <div data-testid={`field-${name}`}>
          <label
            className={`flex items-start gap-2 rounded-md border px-3 py-2 text-sm ${error ? 'border-red-400 bg-red-50' : 'border-slate-200'}`}
          >
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-sky-700"
              disabled={disabled}
              checked={value === true}
              onChange={(e) => onChange(e.target.checked ? true : undefined)}
            />
            <span>
              {label}
              {required ? (
                <span aria-hidden="true" className="text-red-600">
                  {' '}
                  *
                </span>
              ) : null}
            </span>
          </label>
          {message ? <p className="mt-1 text-xs text-red-700">{message}</p> : null}
        </div>
      );
    case 'textarea':
      return (
        <FormField label={label} required={required} error={message}>
          <Textarea
            rows={3}
            disabled={disabled}
            value={typeof value === 'string' ? value : ''}
            onChange={(e) => onChange(e.target.value === '' ? undefined : e.target.value)}
          />
        </FormField>
      );
    case 'number':
      return (
        <FormField label={label} required={required} error={message}>
          <Input
            dir="ltr"
            inputMode="numeric"
            disabled={disabled}
            value={
              typeof value === 'number' ? String(value) : typeof value === 'string' ? value : ''
            }
            onChange={(e) => {
              const raw = e.target.value.trim();
              if (raw === '') {
                onChange(undefined);
                return;
              }
              const n = Number(raw);
              onChange(Number.isFinite(n) ? n : raw);
            }}
          />
        </FormField>
      );
    case 'datetime':
      return (
        <FormField label={label} required={required} error={message}>
          <Input
            type="datetime-local"
            disabled={disabled}
            value={typeof value === 'string' ? value : ''}
            onChange={(e) => onChange(e.target.value === '' ? undefined : e.target.value)}
          />
        </FormField>
      );
    default:
      return (
        <FormField label={label} required={required} error={message}>
          <Input
            disabled={disabled}
            value={typeof value === 'string' ? value : ''}
            onChange={(e) => onChange(e.target.value === '' ? undefined : e.target.value)}
          />
        </FormField>
      );
  }
}
