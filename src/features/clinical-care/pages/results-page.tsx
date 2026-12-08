import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { PageHeader } from '@/components/feedback/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import type { Schemas } from '@/lib/api/schema';
import { OrderList } from '../components/order-list';
import { useOrderWorklist } from '../hooks/use-clinical-queries';

type View = 'pending' | 'critical' | 'resulted';

/** Lab/imaging/blood worklist: pending requests to result, and critical results to acknowledge. */
export function ResultsPage() {
  const { t } = useTranslation();
  const [view, setView] = useState<View>('pending');
  const [orderType, setOrderType] = useState<Schemas['OrderType'] | ''>('');
  const filters = {
    ...(view === 'pending' ? { status: 'requested' as const } : {}),
    ...(view === 'resulted' ? { status: 'resulted' as const } : {}),
    ...(view === 'critical' ? { criticalUnacknowledged: true } : {}),
    ...(orderType ? { orderType } : {}),
  };
  const orders = useOrderWorklist(filters);
  return (
    <div className="space-y-4">
      <PageHeader
        title={t('clinical.results.title')}
        description={t('clinical.results.description')}
        actions={
          <>
            <NativeSelect
              aria-label={t('clinical.results.view')}
              className="w-52"
              value={view}
              onChange={(e) => setView(e.target.value as View)}
            >
              <option value="pending">{t('clinical.results.pending')}</option>
              <option value="critical">{t('clinical.results.critical')}</option>
              <option value="resulted">{t('clinical.results.resulted')}</option>
            </NativeSelect>
            <NativeSelect
              aria-label={t('clinical.orders.type')}
              className="w-40"
              value={orderType}
              onChange={(e) => setOrderType(e.target.value as Schemas['OrderType'] | '')}
            >
              <option value="">{t('clinical.notes.all')}</option>
              {(['lab', 'imaging', 'blood'] as const).map((x) => (
                <option key={x} value={x}>
                  {t(`clinical.orders.types.${x}`)}
                </option>
              ))}
            </NativeSelect>
          </>
        }
      />
      <Card>
        <CardContent className="pt-6">
          {orders.isPending ? (
            <Skeleton className="h-32" />
          ) : orders.isError ? (
            <ErrorState error={orders.error} onRetry={() => void orders.refetch()} />
          ) : orders.data.length === 0 ? (
            <EmptyState title={t('clinical.results.empty')} />
          ) : (
            <OrderList orders={orders.data} showPatient />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
