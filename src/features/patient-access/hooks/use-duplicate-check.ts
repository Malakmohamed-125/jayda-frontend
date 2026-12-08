import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { normalizeDigits } from '@/lib/validation/egyptian-national-id';
import { checkPatientDuplicates } from '../api/patients.api';
import { patientKeys } from '../api/patient-query-keys';

interface DuplicateInput {
  nationalId: string;
  fullNameAr: string;
  phone: string;
  birthDate: string;
  excludePatientId?: string | undefined;
}

/**
 * Live duplicate detection while typing (FAP B2). Runs only once there is enough data to match
 * (a complete national ID, or a name plus phone/birth date). Rules are server-side (A-03).
 */
export function useDuplicateCheck(input: DuplicateInput, enabled = true) {
  const debounced = useDebouncedValue(input, 400);
  const nationalId = normalizeDigits(debounced.nationalId);
  const name = debounced.fullNameAr.trim();
  const hasNid = /^\d{14}$/.test(nationalId);
  const hasNameCombo =
    name.split(/\s+/).length >= 2 &&
    (debounced.phone.length >= 11 || debounced.birthDate.length === 10);
  const body = {
    nationalId: hasNid ? nationalId : null,
    fullNameAr: name || null,
    phone: normalizeDigits(debounced.phone) || null,
    birthDate: debounced.birthDate || null,
    excludePatientId: debounced.excludePatientId ?? null,
  };
  return useQuery({
    queryKey: patientKeys.duplicates(body),
    queryFn: ({ signal }) => checkPatientDuplicates(body, signal),
    enabled: enabled && (hasNid || hasNameCombo),
    staleTime: 10_000,
    placeholderData: keepPreviousData,
  });
}
