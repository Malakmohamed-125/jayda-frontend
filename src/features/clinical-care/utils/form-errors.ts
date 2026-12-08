import { useTranslation } from 'react-i18next';

const CODES = [
  'required',
  'invalid_format',
  'too_short',
  'too_long',
  'out_of_range',
  'not_unique',
  'mismatch',
  'invalid',
] as const;
type Code = (typeof CODES)[number];

/** Zod and server field errors carry a code; this turns it into localized text. */
export function useFieldErrorText() {
  const { t } = useTranslation();
  return (code: string | undefined): string | undefined => {
    if (!code) return undefined;
    const known: Code = (CODES as readonly string[]).includes(code) ? (code as Code) : 'invalid';
    return t(`errors.field.${known}`);
  };
}

/** Optional number from a text/number input value ('' -> null). */
export function toNumberOrNull(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === '') return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : Number.NaN;
}
