import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCriticalMutation } from '@/lib/query/use-critical-mutation';
import {
  addRelatedPerson,
  listRelatedPersons,
  removeRelatedPerson,
  updateRelatedPerson,
} from '../api/patients.api';
import { patientKeys } from '../api/patient-query-keys';
import type { RelatedPerson, RelatedPersonInput } from '../types/patient.types';

/** Add: idempotent create with uncertain-outcome verification (same pattern as registration). */
export function useAddRelatedPerson(patientId: string, onConfirmed: () => void) {
  const queryClient = useQueryClient();
  return useCriticalMutation<RelatedPersonInput, RelatedPerson>({
    mutationFn: (body, key) => addRelatedPerson(patientId, body, key),
    recoverFromOperation: async (operation) => {
      const people = await listRelatedPersons(patientId);
      const person = people.find((p) => p.id === operation.resourceId);
      if (!person) throw new Error('Related person not found after verification');
      return person;
    },
    onConfirmed: async () => {
      await queryClient.invalidateQueries({ queryKey: patientKeys.relatedPersons(patientId) });
      onConfirmed();
    },
  });
}

/** Update: optimistic locking with rowVersion; a stale version is rejected with 409. */
export function useUpdateRelatedPerson(patientId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ personId, body }: { personId: string; body: RelatedPerson }) =>
      updateRelatedPerson(patientId, personId, body),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: patientKeys.relatedPersons(patientId) }),
  });
}

/** Remove: DELETE is idempotent; the list is refreshed from the server afterwards. */
export function useRemoveRelatedPerson(patientId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (personId: string) => removeRelatedPerson(patientId, personId),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: patientKeys.relatedPersons(patientId) }),
  });
}
