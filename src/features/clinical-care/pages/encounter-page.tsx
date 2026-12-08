import { ArrowLeft, BedDouble } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';
import { ErrorState } from '@/components/feedback/error-state';
import { PageHeader } from '@/components/feedback/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { usePermission } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatDateTime } from '@/lib/dates/format';
import { AllergiesProblemsTab } from '../components/allergies-problems-tab';
import { ClinicalPatientBanner } from '../components/clinical-patient-banner';
import { CompleteEncounterButton } from '../components/complete-encounter-button';
import { DischargeTab } from '../components/discharge-tab';
import { FormsPanel } from '../components/forms-panel';
import { HistoryTab } from '../components/history-tab';
import { MedicationsTab } from '../components/medications-tab';
import { NotesTab } from '../components/notes-tab';
import { ObstetricsTab } from '../components/obstetrics-tab';
import { OrdersTab } from '../components/orders-tab';
import { SummaryTab } from '../components/summary-tab';
import { UsagePanel } from '../components/usage-panel';
import { VitalsTab } from '../components/vitals-tab';
import { useEncounter } from '../hooks/use-clinical-queries';
import { patientName } from '../utils/display';

const TABS = [
  'summary',
  'notes',
  'vitals',
  'history',
  'allergies',
  'orders',
  'medications',
  'obstetrics',
  'forms',
  'usage',
  'discharge',
] as const;
type Tab = (typeof TABS)[number];

/** Encounter workspace: every clinical record for one visit or stay, one tab per area. */
export function EncounterPage() {
  const { encounterId = '' } = useParams();
  const { t, i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  const encounter = useEncounter(encounterId);
  const canManage = usePermission(PERMISSIONS.encounterManage);
  const canSeeAdmission = usePermission(PERMISSIONS.admissionRead);
  if (encounter.isPending) return <Skeleton className="h-64" />;
  if (encounter.isError)
    return <ErrorState error={encounter.error} onRetry={() => void encounter.refetch()} />;
  const e = encounter.data;
  const visible = TABS.filter((tab) => {
    if (tab === 'obstetrics') return e.patientSex === 'female';
    if (tab === 'discharge') return e.encounterType !== 'outpatient';
    return true;
  });
  const requested = params.get('tab') as Tab | null;
  const tab: Tab = requested && visible.includes(requested) ? requested : 'summary';
  return (
    <div className="space-y-4">
      <PageHeader
        title={t(`clinical.encounter.types.${e.encounterType}`)}
        description={t('clinical.encounter.meta', {
          attending: i18n.language === 'en' ? e.attendingNameEn : e.attendingNameAr,
          started: formatDateTime(e.startedAt, i18n.language),
        })}
        actions={
          <>
            <Badge tone={e.status === 'open' ? 'success' : 'neutral'}>
              {t(`clinical.encounter.status.${e.status}`)}
            </Badge>
            {e.admissionId && canSeeAdmission ? (
              <Button asChild variant="secondary" size="sm">
                <Link to={`/admissions/${e.admissionId}`} data-testid="open-admission">
                  <BedDouble aria-hidden="true" />
                  {t('clinical.encounter.admission')}
                </Link>
              </Button>
            ) : null}
            {canManage && e.status === 'open' && e.encounterType === 'outpatient' ? (
              <CompleteEncounterButton encounter={e} />
            ) : null}
            <Button asChild variant="ghost" size="sm">
              <Link to={e.encounterType === 'outpatient' ? '/outpatient/my-day' : '/clinical/ward'}>
                <ArrowLeft aria-hidden="true" className="rtl:rotate-180" />
                {t('common.actions.back')}
              </Link>
            </Button>
          </>
        }
      />
      <ClinicalPatientBanner
        patientId={e.patientId}
        name={patientName(e, i18n.language)}
        mrn={e.patientMrn}
        sex={e.patientSex}
        birthDate={e.patientBirthDate}
        location={e.location}
      />
      <Tabs
        value={tab}
        onValueChange={(value) =>
          setParams(
            (prev) => {
              const next = new URLSearchParams(prev);
              next.set('tab', value);
              return next;
            },
            { replace: true },
          )
        }
      >
        <TabsList className="flex-wrap">
          {visible.map((v) => (
            <TabsTrigger key={v} value={v}>
              {t(`clinical.tabs.${v}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="summary" className="pt-4">
          <SummaryTab encounter={e} />
        </TabsContent>
        <TabsContent value="notes" className="pt-4">
          <NotesTab encounter={e} />
        </TabsContent>
        <TabsContent value="vitals" className="pt-4">
          <VitalsTab encounter={e} />
        </TabsContent>
        <TabsContent value="history" className="pt-4">
          <HistoryTab encounter={e} />
        </TabsContent>
        <TabsContent value="allergies" className="pt-4">
          <AllergiesProblemsTab encounter={e} />
        </TabsContent>
        <TabsContent value="orders" className="pt-4">
          <OrdersTab encounter={e} />
        </TabsContent>
        <TabsContent value="medications" className="pt-4">
          <MedicationsTab encounter={e} />
        </TabsContent>
        {e.patientSex === 'female' ? (
          <TabsContent value="obstetrics" className="pt-4">
            <ObstetricsTab encounter={e} />
          </TabsContent>
        ) : null}
        <TabsContent value="forms" className="pt-4">
          <FormsPanel
            scope={{ patientId: e.patientId, encounterId: e.id }}
            writable={e.status === 'open'}
          />
        </TabsContent>
        <TabsContent value="usage" className="pt-4">
          <UsagePanel
            scope={{ encounterId: e.id }}
            patientId={e.patientId}
            writable={e.status === 'open'}
          />
        </TabsContent>
        {e.encounterType !== 'outpatient' ? (
          <TabsContent value="discharge" className="pt-4">
            <DischargeTab encounter={e} />
          </TabsContent>
        ) : null}
      </Tabs>
    </div>
  );
}
