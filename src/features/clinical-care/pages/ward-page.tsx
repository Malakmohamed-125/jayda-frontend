import { BedDouble } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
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

/** Open in-patient and day-case stays (admission itself is DEP; stays are seeded in the mock). */
export function WardPage() {
  const { t, i18n } = useTranslation();
  const encounters = useEncounterList({ status: 'open' });
  const stays = (encounters.data ?? []).filter((e) => e.encounterType !== 'outpatient');
  return (
    <div className="space-y-4">
      <PageHeader title={t('clinical.ward.title')} description={t('clinical.ward.description')} />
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
                        to={`/clinical/encounters/${e.id}`}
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
