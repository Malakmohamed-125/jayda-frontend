import { useQueryClient } from '@tanstack/react-query';
import { useCriticalMutation } from '@/lib/query/use-critical-mutation';
import { getPatient, registerPatient } from '../api/patients.api';
import { patientKeys } from '../api/patient-query-keys';
import type { Patient, PatientCreate } from '../types/patient.types';

/**
 * Register a patient: idempotent, no automatic retry, uncertain-outcome verification,
 * and patient lists refreshed only after the server confirms.
 */
export function useRegisterPatient(onConfirmed: (patient: Patient) => void) {
  const queryClient = useQueryClient();
  return useCriticalMutation<PatientCreate, Patient>({
    mutationFn: (body, key) => registerPatient(body, key),
    recoverFromOperation: (operation) => {
      if (!operation.resourceId) throw new Error('Operation has no resource');
      return getPatient(operation.resourceId);
    },
    onConfirmed: async (patient) => {
      queryClient.setQueryData(patientKeys.detail(patient.id), patient);
      await queryClient.invalidateQueries({ queryKey: patientKeys.lists() });
      onConfirmed(patient);
    },
  });
}
