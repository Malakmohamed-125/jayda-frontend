import { useMemo } from 'react';
import { useWatch, type Control, type FieldValues } from 'react-hook-form';
import type { ZodType } from 'zod';

/**
 * Whether the form's current values already pass its schema, and how many fields still need
 * attention. Used to grey out the submit button until the form is ready (CL-16).
 */
export function useFormReadiness<TValues extends FieldValues>(
  schema: ZodType,
  control: Control<TValues>,
): { ready: boolean; missing: number } {
  const values = useWatch({ control });
  return useMemo(() => {
    const result = schema.safeParse(values);
    if (result.success) return { ready: true, missing: 0 };
    const fields = new Set(result.error.issues.map((i) => i.path.join('.')));
    return { ready: false, missing: fields.size };
  }, [schema, values]);
}

/** Readiness from a form's current validation errors (one entry per field that needs attention). */
export function formReadiness(errors: Record<string, unknown>): {
  ready: boolean;
  missing: number;
} {
  const missing = Object.keys(errors).length;
  return { ready: missing === 0, missing };
}
