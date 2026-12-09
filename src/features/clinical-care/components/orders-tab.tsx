import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { FormField } from '@/components/forms/form-field';
import { SubmitButton } from '@/components/forms/submit-readiness';
import { formReadiness } from '@/components/forms/use-form-readiness';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import type { Schemas } from '@/lib/api/schema';
import { usePermission } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { createOrder } from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';
import { useClinicalCommand } from '../hooks/use-clinical-command';
import { useClinicalReference, useEncounterOrders } from '../hooks/use-clinical-queries';
import { useFieldErrorText } from '../utils/form-errors';
import { OrderList } from './order-list';

function OrderForm({ encounterId }: { encounterId: string }) {
  const { t, i18n } = useTranslation();
  const errorText = useFieldErrorText();
  const reference = useClinicalReference();
  const [orderType, setOrderType] = useState<Schemas['OrderType']>('lab');
  const [testCode, setTestCode] = useState('');
  const [priority, setPriority] = useState<'routine' | 'urgent'>('routine');
  const [clinicalNote, setClinicalNote] = useState('');
  const [error, setError] = useState<string | undefined>();
  const tests = (reference.data?.tests ?? []).filter((x) => x.orderType === orderType);
  const command = useClinicalCommand({
    run: (body: Schemas['OrderCreate'], key) => createOrder(encounterId, body, key),
    invalidate: [clinicalKeys.orders()],
    onDone: () => {
      setTestCode('');
      setClinicalNote('');
      setPriority('routine');
    },
  });
  const readiness = formReadiness(testCode ? {} : { testCode: 'required' });
  return (
    <form
      noValidate
      className="space-y-3"
      data-testid="order-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!testCode) {
          setError('required');
          return;
        }
        setError(undefined);
        void command.submit({ testCode, priority, clinicalNote: clinicalNote.trim() || null });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-4">
        <FormField label={t('clinical.orders.type')}>
          <NativeSelect
            value={orderType}
            onChange={(e) => {
              setOrderType(e.target.value as Schemas['OrderType']);
              setTestCode('');
            }}
          >
            {(['lab', 'imaging', 'blood'] as const).map((type) => (
              <option key={type} value={type}>
                {t(`clinical.orders.types.${type}`)}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField label={t('clinical.orders.test')} required error={errorText(error)}>
          <NativeSelect value={testCode} onChange={(e) => setTestCode(e.target.value)}>
            <option value="">{t('clinical.common.select')}</option>
            {tests.map((x) => (
              <option key={x.code} value={x.code}>
                {i18n.language === 'en' ? x.nameEn : x.nameAr}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField label={t('clinical.orders.priority')}>
          <NativeSelect
            value={priority}
            onChange={(e) => setPriority(e.target.value as 'routine' | 'urgent')}
          >
            <option value="routine">{t('clinical.orders.routine')}</option>
            <option value="urgent">{t('clinical.orders.urgent')}</option>
          </NativeSelect>
        </FormField>
        <FormField label={t('clinical.orders.clinicalNote')}>
          <Input
            value={clinicalNote}
            maxLength={300}
            onChange={(e) => setClinicalNote(e.target.value)}
          />
        </FormField>
      </div>
      <MutationOutcomeAlert
        outcome={command.outcome}
        onVerify={() => void command.verify()}
        hideKinds={['validation']}
      />
      <div className="flex justify-end">
        <SubmitButton
          {...readiness}
          pending={command.isPending}
          pendingLabel={t('common.states.saving')}
          disabled={command.isPending || command.isBlocked}
        >
          {t('clinical.orders.add')}
        </SubmitButton>
      </div>
    </form>
  );
}

export function OrdersTab({ encounter }: { encounter: Schemas['Encounter'] }) {
  const { t } = useTranslation();
  const canOrder = usePermission(PERMISSIONS.orderWrite);
  const orders = useEncounterOrders(encounter.id);
  const open = encounter.status === 'open';
  return (
    <div className="space-y-4">
      {canOrder && open ? (
        <Card>
          <CardHeader>
            <CardTitle>{t('clinical.orders.new')}</CardTitle>
          </CardHeader>
          <CardContent>
            <OrderForm encounterId={encounter.id} />
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>{t('clinical.orders.title')}</CardTitle>
        </CardHeader>
        <CardContent>
          {orders.isPending ? (
            <Skeleton className="h-24" />
          ) : orders.isError ? (
            <ErrorState error={orders.error} onRetry={() => void orders.refetch()} />
          ) : orders.data.length === 0 ? (
            <EmptyState title={t('clinical.orders.empty')} />
          ) : (
            <OrderList orders={orders.data} writable={open} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
