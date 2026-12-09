import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { forwardRef, useState, type InputHTMLAttributes } from 'react';
import { Input } from '@/components/ui/input';
import { dmyToIso, isoToDmy } from '@/lib/dates/format';

type NativeProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'>;

/**
 * Date entry as DD/MM/YYYY in both languages (CL-01). The browser's own date picker is not
 * used because it follows the device locale and may show MM/DD.
 *
 * `value` and `onChange` carry the API format: "YYYY-MM-DD" for a complete real date, "" when
 * empty, and the typed text otherwise, so schema validation reports it as an invalid date.
 * Slashes are inserted while typing digits.
 */
export const DateInput = forwardRef<
  HTMLInputElement,
  NativeProps & { value: string | undefined | null; onChange: (value: string) => void }
>(({ value, onChange, placeholder = 'DD/MM/YYYY', ...props }, ref) => {
  const external = value ?? '';
  const [text, setText] = useState(() => isoToDmy(external));
  const [synced, setSynced] = useState(external);
  // Follow changes made outside this field (e.g. birth date filled from the national ID).
  if (external !== synced) {
    setSynced(external);
    if (toValue(text) !== external) setText(isoToDmy(external));
  }
  return (
    <Input
      ref={ref}
      {...props}
      type="text"
      dir="ltr"
      inputMode="numeric"
      autoComplete="off"
      maxLength={10}
      placeholder={placeholder}
      value={text}
      onChange={(e) => {
        const next = withSlashes(e.target.value, text);
        setText(next);
        const v = toValue(next);
        setSynced(v);
        onChange(v);
      }}
    />
  );
});
DateInput.displayName = 'DateInput';

function toValue(text: string): string {
  if (text.trim() === '') return '';
  return dmyToIso(text) ?? text;
}

/** Adds "/" after the day and month while typing forward; leaves deletions alone. */
function withSlashes(next: string, previous: string): string {
  if (next.length < previous.length) return next;
  // Typing the separator right after an inserted one must not double it ("07//").
  const digits = next.replace(/[^\d/.-]/g, '').replace(/[/.-]{2,}/g, '/');
  if (/^\d{2}$/.test(digits) || /^\d{1,2}[/.-]\d{2}$/.test(digits)) return `${digits}/`;
  return digits;
}

/**
 * DateInput bound to a react-hook-form field. Accepts the id and aria props that FormField
 * passes to its child, so the label and error stay associated.
 */
export function FormDateInput<TValues extends FieldValues>({
  control,
  name,
  ...props
}: NativeProps & { control: Control<TValues>; name: FieldPath<TValues> }) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <DateInput
          {...props}
          ref={field.ref}
          name={field.name}
          value={field.value}
          onChange={field.onChange}
          onBlur={field.onBlur}
        />
      )}
    />
  );
}
