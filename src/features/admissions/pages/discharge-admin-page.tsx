import { LogOut } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { PageHeader } from '@/components/feedback/page-header';
import { Ltr } from '@/components/patient/bidi-text';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/table';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import type { Schemas } from '@/lib/api/schema';
import { Can } from '@/lib/auth/can';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatDate, formatDateTime } from '@/lib/dates/format';
import { useAdmissionList } from '../hooks/use-admission-queries';
import { assignmentText, bi } from '../utils/display';

/**
 * Discharge administration (Module 1): only stays with a pending discharge request, that is,
 * the doctor has given clinical clearance (status `discharge_pending`). "Process discharge" opens
 * the admission with the existing exit dialog, so the clearance rules stay in one place.
 */
export function DischargeAdminPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [q, setQ] = useState('');
  const debounced = useDebouncedValue(q.trim(), 300);
  const list = useAdmissionList({
    status: 'discharge_pending',
    ...(debounced ? { q: debounced } : {}),
  });
  const clearance = (c: Schemas['Clearance'] | null) =>
    c ? (
      <Badge tone="success">{formatDateTime(c.at, lang)}</Badge>
    ) : (
      <Badge tone="warning">{t('admissions.detail.pending')}</Badge>
    );
  return (
    <div className="space-y-4" data-testid="discharge-admin-page">
      <PageHeader
        title={t('admissions.dischargeAdmin.title')}
        description={t('admissions.dischargeAdmin.description')}
      />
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
          </div>
          {list.isPending ? (
            <Skeleton className="h-32" />
          ) : list.isError ? (
            <ErrorState error={list.error} onRetry={() => void list.refetch()} />
          ) : list.data.length === 0 ? (
            <EmptyState title={t('admissions.dischargeAdmin.empty')} />
          ) : (
            <Table scrollLabel={t('admissions.dischargeAdmin.title')} data-testid="discharge-table">
              <THead>
                <Tr>
                  <Th>{t('admissions.columns.number')}</Th>
                  <Th>{t('admissions.columns.patient')}</Th>
                  <Th>{t('admissions.columns.bed')}</Th>
                  <Th>{t('admissions.detail.clinical')}</Th>
                  <Th>{t('admissions.detail.financial')}</Th>
                  <Th>{t('admissions.columns.expected')}</Th>
                  <Th>
                    <span className="sr-only">{t('admissions.dischargeAdmin.process')}</span>
                  </Th>
                </Tr>
              </THead>
              <TBody>
                {list.data.map((a) => (
                  <Tr key={a.id}>
                    <Td>
                      <Link
                        className="font-semibold text-sky-800 underline-offset-2 hover:underline"
                        to={`/admissions/${a.id}`}
                      >
                        <Ltr>{a.admissionNo}</Ltr>
                      </Link>
                    </Td>
                    <Td>
                      {bi(a.patientNameAr, a.patientNameEn, lang)}{' '}
                      <Ltr className="text-xs text-slate-500">{a.patientMrn}</Ltr>
                    </Td>
                    <Td>{a.currentBed ? assignmentText(a.currentBed, lang) : '—'}</Td>
                    <Td>{clearance(a.clinicalClearance)}</Td>
                    <Td>{clearance(a.financialClearance)}</Td>
                    <Td>{formatDate(a.expectedDischargeDate, lang)}</Td>
                    <Td>
                      <Can permission={PERMISSIONS.admissionManage}>
                        <Button asChild size="sm">
                          <Link to={`/admissions/${a.id}#exit`} data-testid="process-discharge">
                            <LogOut aria-hidden="true" />
                            {t('admissions.dischargeAdmin.process')}
                          </Link>
                        </Button>
                      </Can>
                    </Td>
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
