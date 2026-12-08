import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Navigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { PageHeader } from '@/components/feedback/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { toApiError } from '@/lib/api/api-error';
import { patientKeys } from '../api/patient-query-keys';
import { PatientEditForm } from '../components/patient-edit-form';
import { PatientIdentityBanner } from '../components/patient-identity-banner';
import { usePatient } from '../hooks/use-patient-queries';

export function PatientEditPage() {
  const { t } = useTranslation();
  const { patientId = '' } = useParams();
  const [savedId, setSavedId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const query = usePatient(patientId);

  // Navigate after the saved state has rendered, so the unsaved-changes guard sees a clean form.
  if (savedId) return <Navigate to={`/patients/${savedId}`} />;
  if (query.isPending) return <Skeleton className="mx-auto h-96 max-w-5xl" />;
  if (query.isError) {
    return toApiError(query.error).kind === 'not_found' ? (
      <EmptyState
        title={t('patients.profile.notFound')}
        description={t('patients.profile.notFoundHint')}
      />
    ) : (
      <ErrorState error={query.error} onRetry={() => void query.refetch()} />
    );
  }
  const patient = query.data;
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title={t('patients.edit.title')} />
      <PatientIdentityBanner patient={patient} />
      {patient.status !== 'active' ? (
        <InlineAlert tone="warning" title={t('patients.edit.notEditable')} />
      ) : (
        <PatientEditForm
          // A new server version remounts the form with fresh defaults.
          key={patient.rowVersion}
          patient={patient}
          onSaved={(saved) => {
            toast.success(t('patients.edit.saved'));
            setSavedId(saved.id);
          }}
          onReloadLatest={() => {
            void queryClient.invalidateQueries({
              queryKey: patientKeys.detail(patientId),
              exact: true,
            });
          }}
        />
      )}
    </div>
  );
}
