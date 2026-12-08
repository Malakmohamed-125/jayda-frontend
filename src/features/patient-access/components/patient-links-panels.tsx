import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { Ltr } from '@/components/patient/bidi-text';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/table';
import { formatDateTime } from '@/lib/dates/format';
import { usePatientAdmissions, usePatientMerges } from '../hooks/use-patient-links';
import type { Patient } from '../types/patient.types';

/** Banner on a merged record, and the merge audit lines on either record. */
export function MergeNotice({ patient }: { patient: Patient }) {
  const { t, i18n } = useTranslation();
  const merges = usePatientMerges(patient.id);
  const lines = merges.data ?? [];
  if (patient.status !== 'merged' && lines.length === 0) return null;
  return (
    <InlineAlert
      tone={patient.status === 'merged' ? 'warning' : 'info'}
      title={
        patient.status === 'merged' ? t('patients.merge.mergedInto') : t('patients.merge.history')
      }
      action={
        patient.mergedIntoId ? (
          <Button asChild variant="secondary" size="sm">
            <Link to={`/patients/${patient.mergedIntoId}`}>{t('patients.merge.openSurvivor')}</Link>
          </Button>
        ) : undefined
      }
    >
      <ul className="space-y-1 text-xs" data-testid="merge-history">
        {lines.map((m) => (
          <li key={m.id}>
            {t('patients.merge.historyLine', {
              merged: m.mergedMrn,
              survivor: m.survivorMrn,
              at: formatDateTime(m.mergedAt, i18n.language),
              by: i18n.language === 'en' ? m.mergedByNameEn : m.mergedByNameAr,
              reason: m.reason,
            })}{' '}
            {t('patients.merge.moved', m.moved)}
          </li>
        ))}
      </ul>
    </InlineAlert>
  );
}

const TONE = { admitted: 'info', discharge_pending: 'warning', discharged: 'neutral' } as const;

export function PatientAdmissionsTab({ patientId }: { patientId: string }) {
  const { t, i18n } = useTranslation();
  const query = usePatientAdmissions(patientId);
  if (query.isPending) return <Skeleton className="h-16" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (query.data.length === 0) return <EmptyState title={t('patients.admissions.empty')} />;
  return (
    <Table scrollLabel={t('patients.profile.tabs.admissions')}>
      <THead>
        <Tr>
          <Th>{t('patients.admissions.number')}</Th>
          <Th>{t('patients.admissions.admittedAt')}</Th>
          <Th>{t('patients.admissions.bed')}</Th>
          <Th>{t('patients.admissions.status')}</Th>
        </Tr>
      </THead>
      <TBody>
        {query.data.map((a) => (
          <Tr key={a.id}>
            <Td>
              <Link className="font-semibold text-sky-800 underline" to={`/admissions/${a.id}`}>
                <Ltr>{a.admissionNo}</Ltr>
              </Link>
            </Td>
            <Td>{formatDateTime(a.admittedAt, i18n.language)}</Td>
            <Td>
              {a.currentBed
                ? i18n.language === 'en'
                  ? `${a.currentBed.roomNameEn} · ${a.currentBed.bedCode}`
                  : `${a.currentBed.roomNameAr} · ${a.currentBed.bedCode}`
                : '—'}
            </Td>
            <Td>
              <Badge tone={TONE[a.status]}>{t(`admissions.status.${a.status}`)}</Badge>
            </Td>
          </Tr>
        ))}
      </TBody>
    </Table>
  );
}
