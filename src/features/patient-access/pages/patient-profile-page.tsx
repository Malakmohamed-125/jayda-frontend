import { BedDouble, CalendarPlus, GitMerge, Pencil } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toApiError } from '@/lib/api/api-error';
import { Can } from '@/lib/auth/can';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { CouplesTab } from '../components/couples-tab';
import { MergeDialog } from '../components/merge-dialog';
import { PatientAppointmentsTab, PatientVisitsTab } from '../components/patient-history-tabs';
import { MergeNotice, PatientAdmissionsTab } from '../components/patient-links-panels';
import { PatientIdentityBanner } from '../components/patient-identity-banner';
import { PatientOverview } from '../components/patient-overview';
import { RelatedPersonsTab } from '../components/related-persons-tab';
import { usePatient } from '../hooks/use-patient-queries';

const TABS = ['overview', 'related', 'couples', 'visits', 'admissions', 'appointments'] as const;
type Tab = (typeof TABS)[number];

export function PatientProfilePage() {
  const { t } = useTranslation();
  const { patientId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.find((x) => x === params.get('tab')) ?? 'overview';
  const query = usePatient(patientId);
  const [merging, setMerging] = useState(false);

  if (query.isPending) {
    return (
      <div className="mx-auto max-w-6xl space-y-3" aria-busy="true">
        <span className="sr-only">{t('common.states.loading')}</span>
        <Skeleton className="h-24" />
        <Skeleton className="h-64" />
      </div>
    );
  }
  if (query.isError) {
    return toApiError(query.error).kind === 'not_found' ? (
      <EmptyState
        title={t('patients.profile.notFound')}
        description={t('patients.profile.notFoundHint')}
        action={
          <Button asChild variant="secondary">
            <Link to="/patients">{t('patients.profile.backToSearch')}</Link>
          </Button>
        }
      />
    ) : (
      <ErrorState error={query.error} onRetry={() => void query.refetch()} />
    );
  }

  const patient = query.data;
  const active = patient.status === 'active';

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PatientIdentityBanner patient={patient} />
      <MergeNotice patient={patient} />
      {patient.status === 'deceased' ? (
        <InlineAlert tone="danger" title={t('patients.profile.deceasedWarning')} />
      ) : null}
      {active && patient.verificationStatus === 'unverified' ? (
        <InlineAlert tone="warning" title={t('patients.profile.unverifiedWarning')} />
      ) : null}
      {active ? (
        <div className="flex flex-wrap gap-2">
          <Can permission={PERMISSIONS.patientUpdate}>
            <Button asChild variant="secondary">
              <Link to={`/patients/${patient.id}/edit`}>
                <Pencil aria-hidden="true" />
                {t('patients.profile.edit')}
              </Link>
            </Button>
          </Can>
          <Can permission={PERMISSIONS.admissionManage}>
            <Button asChild variant="secondary">
              <Link to={`/admissions/new?patientId=${patient.id}`} data-testid="admit-patient">
                <BedDouble aria-hidden="true" />
                {t('patients.admissions.admit')}
              </Link>
            </Button>
          </Can>
          <Can permission={PERMISSIONS.patientMerge}>
            <Button variant="secondary" onClick={() => setMerging(true)} data-testid="open-merge">
              <GitMerge aria-hidden="true" />
              {t('patients.merge.action')}
            </Button>
          </Can>
          <Can permission={PERMISSIONS.appointmentBook}>
            <Button asChild>
              <Link to={`/outpatient/book?patientId=${patient.id}`}>
                <CalendarPlus aria-hidden="true" />
                {t('patients.profile.book')}
              </Link>
            </Button>
          </Can>
        </div>
      ) : null}
      <Tabs
        value={tab}
        onValueChange={(value) => {
          setParams({ tab: value }, { replace: true });
        }}
      >
        <TabsList>
          {TABS.map((key) => (
            <TabsTrigger key={key} value={key}>
              {t(`patients.profile.tabs.${key}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <Card className="mt-3">
          <CardContent className="p-4">
            <TabsContent value="overview">
              <PatientOverview patient={patient} />
            </TabsContent>
            <TabsContent value="related">
              <RelatedPersonsTab patientId={patient.id} editable={active} />
            </TabsContent>
            <TabsContent value="couples">
              <CouplesTab patient={patient} editable={active} />
            </TabsContent>
            <TabsContent value="admissions">
              <PatientAdmissionsTab patientId={patient.id} />
            </TabsContent>
            <TabsContent value="visits">
              <PatientVisitsTab patientId={patient.id} />
            </TabsContent>
            <TabsContent value="appointments">
              <PatientAppointmentsTab patientId={patient.id} />
            </TabsContent>
          </CardContent>
        </Card>
      </Tabs>
      {merging ? <MergeDialog survivor={patient} onClose={() => setMerging(false)} /> : null}
    </div>
  );
}
