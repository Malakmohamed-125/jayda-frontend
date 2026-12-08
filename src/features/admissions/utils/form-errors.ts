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

/** Turns a field error code (client or server) into localized text. */
export function useFieldErrorText() {
  const { t } = useTranslation();
  return (code: string | undefined): string | undefined => {
    if (!code) return undefined;
    const known: Code = (CODES as readonly string[]).includes(code) ? (code as Code) : 'invalid';
    return t(`errors.field.${known}`);
  };
}
