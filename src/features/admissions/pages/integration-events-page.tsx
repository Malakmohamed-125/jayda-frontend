import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { PageHeader } from '@/components/feedback/page-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/table';
import { formatDateTime } from '@/lib/dates/format';
import { useIntegrationEvents } from '../hooks/use-admission-queries';
import { bi } from '../utils/display';

const MODULES = ['M1', 'M2', 'M3', 'M4', 'M5', 'M8', 'DOCS'] as const;
type Module = (typeof MODULES)[number];
const isModule = (m: string): m is Module => (MODULES as readonly string[]).includes(m);

/** SIMULATED cross-module outbox, so testers can see how the modules talk to each other. */
export function IntegrationEventsPage() {
  const { t, i18n } = useTranslation();
  const [type, setType] = useState('');
  const all = useIntegrationEvents();
  const events = useIntegrationEvents(type || undefined);
  const moduleName = (m: string) => (isModule(m) ? t(`admissions.modules.${m}`) : m);
  const types = [...new Set((all.data ?? []).map((e) => e.type))].sort();
  return (
    <div className="space-y-4">
      <PageHeader
        title={t('admissions.events.title')}
        description={t('admissions.events.description')}
      />
      <InlineAlert tone="warning" title={t('common.mockBannerShort')} />
      <Card>
        <CardContent className="space-y-3 pt-6">
          <NativeSelect
            className="max-w-xs"
            aria-label={t('admissions.events.type')}
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            <option value="">{t('admissions.events.allTypes')}</option>
            {types.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </NativeSelect>
          {events.isPending ? (
            <Skeleton className="h-32" />
          ) : events.isError ? (
            <ErrorState error={events.error} onRetry={() => void events.refetch()} />
          ) : events.data.length === 0 ? (
            <EmptyState title={t('admissions.events.empty')} />
          ) : (
            <Table scrollLabel={t('admissions.events.title')} data-testid="events-table">
              <THead>
                <Tr>
                  <Th>{t('admissions.events.at')}</Th>
                  <Th>{t('admissions.events.type')}</Th>
                  <Th>{t('admissions.events.route')}</Th>
                  <Th>{t('admissions.events.summary')}</Th>
                </Tr>
              </THead>
              <TBody>
                {events.data.map((e) => (
                  <Tr key={e.id}>
                    <Td className="whitespace-nowrap">
                      {formatDateTime(e.occurredAt, i18n.language)}
                    </Td>
                    <Td>
                      <Badge tone="primary" dir="ltr">
                        {e.type}
                      </Badge>
                    </Td>
                    <Td className="text-xs">
                      {moduleName(e.sourceModule)} → {e.targetModules.map(moduleName).join('، ')}
                    </Td>
                    <Td>{bi(e.summaryAr, e.summaryEn, i18n.language)}</Td>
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
