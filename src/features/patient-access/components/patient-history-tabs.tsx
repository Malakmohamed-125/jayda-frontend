import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/table';
import { formatDateTime } from '@/lib/dates/format';
import { usePatientAppointments, usePatientVisits } from '../hooks/use-patient-queries';
import type { PatientAppointment } from '../types/patient.types';
import { useEpisodeText } from '../hooks/use-episode-text';

const pickName = (ar: string | null | undefined, en: string | null | undefined, lang: string) =>
  (lang === 'en' ? en : ar) ?? ar ?? '—';

export function PatientVisitsTab({ patientId }: { patientId: string }) {
  const { t, i18n } = useTranslation();
  const query = usePatientVisits(patientId);
  const episodeText = useEpisodeText();
  if (query.isPending) return <Skeleton className="h-24" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (query.data.length === 0) return <EmptyState title={t('patients.visits.empty')} />;
  return (
    <div className="overflow-x-auto">
      <Table>
        <THead>
          <Tr>
            <Th>{t('patients.visits.openedAt')}</Th>
            <Th>{t('patients.visits.type')}</Th>
            <Th>{t('patients.visits.specialty')}</Th>
            <Th>{t('patients.visits.doctor')}</Th>
            <Th>{t('patients.visits.contractClient')}</Th>
            <Th>{t('patients.episodes.column')}</Th>
            <Th>{t('patients.visits.status')}</Th>
          </Tr>
        </THead>
        <TBody>
          {query.data.map((v) => (
            <Tr key={v.id}>
              <Td>{formatDateTime(v.openedAt, i18n.language)}</Td>
              <Td>{t(`patients.visits.types.${v.visitType}`)}</Td>
              <Td>{pickName(v.specialtyNameAr, v.specialtyNameEn, i18n.language)}</Td>
              <Td>{pickName(v.attendingDoctorNameAr, v.attendingDoctorNameEn, i18n.language)}</Td>
              <Td>
                {v.contractClientNameAr
                  ? pickName(v.contractClientNameAr, v.contractClientNameEn, i18n.language)
                  : '—'}
                {v.payerName ? <span className="block text-xs">{v.payerName}</span> : null}
                {v.priceTierNameAr ? (
                  <span className="block text-xs text-slate-500">
                    {pickName(v.priceTierNameAr, v.priceTierNameEn, i18n.language)}
                  </span>
                ) : null}
              </Td>
              <Td data-testid="visit-episode">{episodeText(v.episode)}</Td>
              <Td>
                <Badge tone={v.status === 'open' ? 'info' : 'neutral'}>
                  {t(`patients.visits.statuses.${v.status}`)}
                </Badge>
                {v.admissionId ? (
                  <Link
                    className="ms-2 text-xs text-sky-800 underline"
                    to={`/admissions/${v.admissionId}`}
                  >
                    {t('patients.visits.admission')}
                  </Link>
                ) : null}
              </Td>
            </Tr>
          ))}
        </TBody>
      </Table>
    </div>
  );
}

const APPOINTMENT_STATUS_TONE: Record<PatientAppointment['status'], BadgeTone> = {
  booked: 'info',
  arrived: 'primary',
  in_consultation: 'warning',
  completed: 'success',
  no_show: 'danger',
  cancelled: 'neutral',
};

export function PatientAppointmentsTab({ patientId }: { patientId: string }) {
  const { t, i18n } = useTranslation();
  const query = usePatientAppointments(patientId);
  if (query.isPending) return <Skeleton className="h-24" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (query.data.length === 0) return <EmptyState title={t('patients.appointments.empty')} />;
  return (
    <div className="overflow-x-auto">
      <Table>
        <THead>
          <Tr>
            <Th>{t('patients.appointments.when')}</Th>
            <Th>{t('patients.appointments.clinic')}</Th>
            <Th>{t('patients.appointments.doctor')}</Th>
            <Th>{t('patients.appointments.status')}</Th>
          </Tr>
        </THead>
        <TBody>
          {query.data.map((a) => (
            <Tr key={a.id}>
              <Td>{formatDateTime(a.startsAt, i18n.language)}</Td>
              <Td>{pickName(a.clinicNameAr, a.clinicNameEn, i18n.language)}</Td>
              <Td>{pickName(a.doctorNameAr, a.doctorNameEn, i18n.language)}</Td>
              <Td>
                <Badge tone={APPOINTMENT_STATUS_TONE[a.status]}>
                  {t(`common.appointmentStatus.${a.status}`)}
                </Badge>
              </Td>
            </Tr>
          ))}
        </TBody>
      </Table>
    </div>
  );
}
