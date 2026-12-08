import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updatePatient } from '../api/patients.api';
import { patientKeys } from '../api/patient-query-keys';
import type { Patient, PatientUpdate } from '../types/patient.types';

/**
 * Update demographics with optimistic locking (rowVersion in the body). No automatic retry.
 * Resending after a lost response is safe: if the first attempt was applied, the stale
 * rowVersion is rejected with VERSION_CONFLICT instead of overwriting.
 */
export function useUpdatePatient(patientId: string) {
  const queryClient = useQueryClient();
  return useMutation<Patient, unknown, PatientUpdate>({
    mutationFn: (body) => updatePatient(patientId, body),
    onSuccess: async (patient) => {
      queryClient.setQueryData(patientKeys.detail(patientId), patient);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: patientKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: patientKeys.appointments(patientId) }),
      ]);
    },
  });
}
