import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { PageHeader } from '@/components/feedback/page-header';
import { Ltr } from '@/components/patient/bidi-text';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/table';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import type { Schemas } from '@/lib/api/schema';
import { Can } from '@/lib/auth/can';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatDate, formatDateTime } from '@/lib/dates/format';
import { useAdmissionList } from '../hooks/use-admission-queries';
import { ADMISSION_TONE, assignmentText, bi } from '../utils/display';

const STATUSES: Schemas['AdmissionStatus'][] = ['admitted', 'discharge_pending', 'discharged'];

export function AdmissionsPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [params] = useSearchParams();
  // The sidebar can preselect a status (?status=discharge_pending) or a document (?open=packet).
  const [status, setStatus] = useState<Schemas['AdmissionStatus'] | ''>(() => {
    const requested = params.get('status');
    return STATUSES.find((s) => s === requested) ?? '';
  });
  const openPacket = params.get('open') === 'packet';
  const [q, setQ] = useState('');
  const debounced = useDebouncedValue(q.trim(), 300);
  const list = useAdmissionList({
    ...(status ? { status } : {}),
    ...(debounced ? { q: debounced } : {}),
  });
  return (
    <div className="space-y-4">
      <PageHeader
        title={t('admissions.title')}
        description={t('admissions.description')}
        actions={
          <Can permission={PERMISSIONS.admissionManage}>
            <Button asChild>
              <Link to="/admissions/new">
                <Plus aria-hidden="true" />
                {t('admissions.newAdmission')}
              </Link>
            </Button>
          </Can>
        }
      />
      {openPacket ? (
        <div data-testid="pick-admission-notice">
          <InlineAlert
            tone="info"
            title={t('common.nav.pickAdmission', {
              section: t('common.nav.items.admissionPacket'),
            })}
          />
        </div>
      ) : null}
      <Card>
        <CardContent className="space-y-3 pt-6">
          <div className="flex flex-wrap gap-2">
            <Input
              className="max-w-sm"
              aria-label={t('admissions.search')}
              placeholder={t('admissions.search')}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <NativeSelect
              className="max-w-xs"
              aria-label={t('admissions.columns.status')}
              value={status}
              onChange={(e) => {
                const v = STATUSES.find((s) => s === e.target.value);
                setStatus(v ?? '');
              }}
            >
              <option value="">{t('admissions.filters.all')}</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`admissions.status.${s}`)}
                </option>
              ))}
            </NativeSelect>
          </div>
          {list.isPending ? (
            <Skeleton className="h-32" />
          ) : list.isError ? (
            <ErrorState error={list.error} onRetry={() => void list.refetch()} />
          ) : list.data.length === 0 ? (
            <EmptyState title={t('admissions.empty')} />
          ) : (
            <Table scrollLabel={t('admissions.title')} data-testid="admissions-table">
              <THead>
                <Tr>
                  <Th>{t('admissions.columns.number')}</Th>
                  <Th>{t('admissions.columns.patient')}</Th>
                  <Th>{t('admissions.columns.bed')}</Th>
                  <Th>{t('admissions.columns.type')}</Th>
                  <Th>{t('admissions.columns.status')}</Th>
                  <Th>{t('admissions.columns.admittedAt')}</Th>
                  <Th>{t('admissions.columns.expected')}</Th>
                </Tr>
              </THead>
              <TBody>
                {list.data.map((a) => (
                  <Tr key={a.id}>
                    <Td>
                      <Link
                        className="font-semibold text-sky-800 underline-offset-2 hover:underline"
                        to={`/admissions/${a.id}${openPacket ? '#packet' : ''}`}
                      >
                        <Ltr>{a.admissionNo}</Ltr>
                      </Link>
                    </Td>
                    <Td>
                      {bi(a.patientNameAr, a.patientNameEn, lang)}{' '}
                      <Ltr className="text-xs text-slate-500">{a.patientMrn}</Ltr>
                    </Td>
                    <Td>{a.currentBed ? assignmentText(a.currentBed, lang) : '—'}</Td>
                    <Td>{t(`admissions.types.${a.admissionType}`)}</Td>
                    <Td>
                      <Badge tone={ADMISSION_TONE[a.status]}>
                        {t(`admissions.status.${a.status}`)}
                      </Badge>
                    </Td>
                    <Td>{formatDateTime(a.admittedAt, lang)}</Td>
                    <Td>{formatDate(a.expectedDischargeDate, lang)}</Td>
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
