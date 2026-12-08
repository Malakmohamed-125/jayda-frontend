import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import type { ApiError } from './api-error';

/**
 * Map backend field errors (problem+json `errors[]`) onto React Hook Form fields (CHK 09).
 * Returns true when at least one error was applied. Unknown fields are ignored.
 */
export function applyFieldErrors<T extends FieldValues>(
  error: ApiError,
  setError: UseFormSetError<T>,
  knownFields: readonly string[],
): boolean {
  let applied = false;
  for (const fieldError of error.fieldErrors) {
    const root = fieldError.field.split('.')[0] ?? '';
    if (!knownFields.includes(root)) continue;
    setError(
      fieldError.field as Path<T>,
      { type: 'server', message: fieldError.code },
      { shouldFocus: !applied },
    );
    applied = true;
  }
  return applied;
}
