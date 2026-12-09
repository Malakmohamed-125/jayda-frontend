import { BedDouble } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { PageHeader } from '@/components/feedback/page-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TBody, THead, Td, Th, Tr } from '@/components/ui/table';
import { formatDateTime } from '@/lib/dates/format';
import { useEncounterList } from '../hooks/use-clinical-queries';
import { patientName } from '../utils/display';

/** Chart parts the sidebar can preselect (?tab=…), with the sidebar label that names them. */
const SECTIONS = {
  summary: 'common.nav.items.chart',
  history: 'common.nav.items.history',
  notes: 'common.nav.items.notes',
  vitals: 'common.nav.items.vitals',
  medications: 'common.nav.items.medications',
  orders: 'common.nav.items.orders',
  obstetrics: 'common.nav.items.obstetrics',
  forms: 'common.nav.items.consents',
  discharge: 'common.nav.items.clinicalDischarge',
} as const;
type Section = keyof typeof SECTIONS;

/**
 * Open in-patient and day-case stays (admission itself is DEP; stays are seeded in the mock).
 * With ?tab=…, choosing a patient opens that part of their chart directly.
 */
export function WardPage() {
  const { t, i18n } = useTranslation();
  const [params] = useSearchParams();
  const requested = params.get('tab');
  const section: Section | null =
    requested && requested in SECTIONS ? (requested as Section) : null;
  const target = (id: string) => `/clinical/encounters/${id}${section ? `?tab=${section}` : ''}`;
  const encounters = useEncounterList({ status: 'open' });
  const stays = (encounters.data ?? []).filter((e) => e.encounterType !== 'outpatient');
  return (
    <div className="space-y-4">
      <PageHeader title={t('clinical.ward.title')} description={t('clinical.ward.description')} />
      {section ? (
        <div data-testid="pick-patient-notice">
          <InlineAlert
            tone="info"
            title={t('common.nav.pickPatient', { section: t(SECTIONS[section]) })}
          />
        </div>
      ) : null}
      <Card>
        <CardContent className="pt-6">
          {encounters.isPending ? (
            <Skeleton className="h-32" />
          ) : encounters.isError ? (
            <ErrorState error={encounters.error} onRetry={() => void encounters.refetch()} />
          ) : stays.length === 0 ? (
            <EmptyState title={t('clinical.ward.empty')} />
          ) : (
            <Table data-testid="ward-table" scrollLabel={t('clinical.ward.title')}>
              <THead>
                <Tr>
                  <Th>{t('clinical.ward.location')}</Th>
                  <Th>{t('clinical.ward.patient')}</Th>
                  <Th>{t('clinical.ward.type')}</Th>
                  <Th>{t('clinical.ward.attending')}</Th>
                  <Th>{t('clinical.ward.since')}</Th>
                </Tr>
              </THead>
              <TBody>
                {stays.map((e) => (
                  <Tr key={e.id}>
                    <Td>
                      <span className="flex items-center gap-1">
                        <BedDouble aria-hidden="true" className="size-4 text-slate-400" />
                        {e.location ?? '—'}
                      </span>
                    </Td>
                    <Td>
                      <Link
                        className="font-semibold text-sky-800 underline-offset-2 hover:underline"
                        to={target(e.id)}
                      >
                        {patientName(e, i18n.language)}
                      </Link>{' '}
                      <span dir="ltr" className="text-xs text-slate-500">
                        {e.patientMrn}
                      </span>
                    </Td>
                    <Td>
                      <Badge tone="neutral">
                        {t(`clinical.encounter.types.${e.encounterType}`)}
                      </Badge>
                    </Td>
                    <Td>{i18n.language === 'en' ? e.attendingNameEn : e.attendingNameAr}</Td>
                    <Td>{formatDateTime(e.startedAt, i18n.language)}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
