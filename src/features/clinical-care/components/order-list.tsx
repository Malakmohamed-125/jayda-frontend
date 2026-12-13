import { AlertOctagon, CheckCheck, FlaskConical, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { FormField } from '@/components/forms/form-field';
import { SubmitButton } from '@/components/forms/submit-readiness';
import { formReadiness } from '@/components/forms/use-form-readiness';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { Schemas } from '@/lib/api/schema';
import { usePermission } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatDateTime } from '@/lib/dates/format';
import { acknowledgeResult, cancelOrder, enterResult } from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';
import { useClinicalCommand } from '../hooks/use-clinical-command';
import { useClinicalReference } from '../hooks/use-clinical-queries';
import { patientName } from '../utils/display';
import { useFieldErrorText } from '../utils/form-errors';
import { ClinicalFileField, ClinicalFileLine } from './clinical-files';
import { ReasonDialog } from './reason-dialog';

type Order = Schemas['ClinicalOrder'];

function ResultDialog({ order, onClose }: { order: Order; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const errorText = useFieldErrorText();
  const reference = useClinicalReference();
  const test = reference.data?.tests.find((x) => x.code === order.testCode);
  const numeric = order.orderType === 'lab' && test?.unit != null;
  const [value, setValue] = useState('');
  const [valueText, setValueText] = useState('');
  const [reportText, setReportText] = useState('');
  const [file, setFile] = useState<Schemas['ClinicalFile'] | null>(null);
  const [uploading, setUploading] = useState(false);
  const [markCritical, setMarkCritical] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const command = useClinicalCommand({
    run: (body: Schemas['ResultEntry'], key) => enterResult(order.id, body, key),
    invalidate: [clinicalKeys.orders(), clinicalKeys.patient(order.patientId)],
    onDone: onClose,
  });
  const entered = value.trim() === '' ? null : Number(value);
  const readiness = formReadiness(
    entered !== null && !Number.isFinite(entered)
      ? { value: 'invalid_format' }
      : entered === null && !valueText.trim() && !reportText.trim() && !file
        ? { value: 'required' }
        : {},
  );
  return (
    <Dialog open onOpenChange={(o) => !o && !command.isPending && onClose()}>
      <DialogContent
        title={t('clinical.orders.enterResult')}
        description={`${i18n.language === 'en' ? order.testNameEn : order.testNameAr} · ${patientName(order, i18n.language)}`}
      >
        <form
          noValidate
          className="space-y-3"
          data-testid="result-form"
          onSubmit={(e) => {
            e.preventDefault();
            const n = value.trim() === '' ? null : Number(value);
            if (n !== null && !Number.isFinite(n)) {
              setError('invalid_format');
              return;
            }
            if (n === null && !valueText.trim() && !reportText.trim() && !file) {
              setError('required');
              return;
            }
            setError(undefined);
            void command.submit({
              rowVersion: order.rowVersion,
              value: n,
              valueText: valueText.trim() || null,
              reportText: reportText.trim() || null,
              fileId: file?.id ?? null,
              markCritical,
            });
          }}
        >
          {numeric ? (
            <FormField
              label={`${t('clinical.orders.value')} (${test.unit ?? ''})`}
              hint={
                test.refLow !== null || test.refHigh !== null
                  ? t('clinical.orders.refRange', {
                      low: test.refLow ?? '—',
                      high: test.refHigh ?? '—',
                    })
                  : undefined
              }
              error={errorText(error)}
            >
              <Input
                dir="ltr"
                inputMode="decimal"
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </FormField>
          ) : (
            <FormField label={t('clinical.orders.valueText')} error={errorText(error)}>
              <Input
                value={valueText}
                maxLength={200}
                onChange={(e) => setValueText(e.target.value)}
              />
            </FormField>
          )}
          <FormField label={t('clinical.orders.reportText')}>
            <Textarea
              rows={4}
              maxLength={8000}
              value={reportText}
              onChange={(e) => setReportText(e.target.value)}
            />
          </FormField>
          <FormField label={t('clinical.orders.fileName')} hint={t('clinical.orders.fileHint')}>
            <ClinicalFileField
              purpose="result"
              patientId={order.patientId}
              orderId={order.id}
              value={file}
              onChange={setFile}
              onBusyChange={setUploading}
              testId="result-file"
            />
          </FormField>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={markCritical} onCheckedChange={(c) => setMarkCritical(c === true)} />
            {t('clinical.orders.markCritical')}
          </label>
          <MutationOutcomeAlert
            outcome={command.outcome}
            onVerify={() => void command.verify()}
            hideKinds={['validation']}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              {t('common.actions.close')}
            </Button>
            <SubmitButton
              {...readiness}
              pending={command.isPending}
              pendingLabel={t('common.states.saving')}
              disabled={command.isPending || command.isBlocked || uploading}
            >
              {t('clinical.orders.saveResult')}
            </SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AcknowledgeButton({ order }: { order: Order }) {
  const { t } = useTranslation();
  const command = useClinicalCommand({
    run: (_: null, key) => acknowledgeResult(order.id, order.rowVersion, key),
    invalidate: [clinicalKeys.orders(), clinicalKeys.patient(order.patientId)],
  });
  return (
    <span className="flex flex-col items-end gap-1">
      <Button
        size="sm"
        variant="danger"
        onClick={() => void command.submit(null)}
        disabled={command.isPending || command.isBlocked}
        data-testid="acknowledge-critical"
      >
        <CheckCheck aria-hidden="true" />
        {t('clinical.orders.acknowledge')}
      </Button>
      <MutationOutcomeAlert outcome={command.outcome} onVerify={() => void command.verify()} />
    </span>
  );
}

function CancelButton({ order }: { order: Order }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const command = useClinicalCommand({
    run: (reason: string, key) =>
      cancelOrder(order.id, { rowVersion: order.rowVersion, reason }, key),
    invalidate: [clinicalKeys.orders()],
  });
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        <XCircle aria-hidden="true" />
        {t('clinical.orders.cancel')}
      </Button>
      {open ? (
        <ReasonDialog
          title={t('clinical.orders.cancelTitle')}
          label={t('clinical.common.reason')}
          submitLabel={t('clinical.orders.cancel')}
          destructive
          command={command}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

/** Orders with their result, abnormal/critical flags and the actions the user's role allows. */
export function OrderList({
  orders,
  showPatient = false,
  writable = true,
}: {
  orders: Order[];
  showPatient?: boolean;
  writable?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const canOrder = usePermission(PERMISSIONS.orderWrite);
  const canResult = usePermission(PERMISSIONS.resultWrite);
  const canAck = usePermission(PERMISSIONS.resultAcknowledge);
  const [resulting, setResulting] = useState<Order | null>(null);
  return (
    <>
      <ul className="divide-y divide-slate-100" data-testid="order-list">
        {orders.map((o) => {
          const r = o.result;
          const unacknowledgedCritical = r?.critical && !r.acknowledgedAt;
          return (
            <li
              key={o.id}
              className={
                unacknowledgedCritical ? 'space-y-1 bg-red-50 px-2 py-3' : 'space-y-1 py-3'
              }
              data-testid="order-item"
            >
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <FlaskConical aria-hidden="true" className="size-4 text-slate-400" />
                <span className="font-semibold">
                  {i18n.language === 'en' ? o.testNameEn : o.testNameAr}
                </span>
                <Badge tone="neutral">{t(`clinical.orders.types.${o.orderType}`)}</Badge>
                {o.priority === 'urgent' ? (
                  <Badge tone="warning">{t('clinical.orders.urgent')}</Badge>
                ) : null}
                <Badge
                  tone={
                    o.status === 'resulted'
                      ? 'success'
                      : o.status === 'cancelled'
                        ? 'neutral'
                        : 'info'
                  }
                >
                  {t(`clinical.orders.status.${o.status}`)}
                </Badge>
                {showPatient ? (
                  <span>
                    {patientName(o, i18n.language)} · <span dir="ltr">{o.patientMrn}</span>
                  </span>
                ) : null}
                <span className="text-xs text-slate-600">
                  {formatDateTime(o.requestedAt, i18n.language)}
                </span>
                <span className="ms-auto flex flex-wrap gap-1">
                  {writable && canResult && o.status === 'requested' ? (
                    <Button size="sm" variant="secondary" onClick={() => setResulting(o)}>
                      {t('clinical.orders.enterResult')}
                    </Button>
                  ) : null}
                  {writable && canOrder && o.status === 'requested' ? (
                    <CancelButton order={o} />
                  ) : null}
                  {canAck && unacknowledgedCritical ? <AcknowledgeButton order={o} /> : null}
                </span>
              </div>
              {o.clinicalNote ? <p className="text-xs text-slate-600">{o.clinicalNote}</p> : null}
              {r ? (
                <div className="text-sm" data-testid="order-result">
                  {r.critical ? (
                    <Badge tone="danger">
                      <AlertOctagon aria-hidden="true" className="size-3" />
                      {t('clinical.orders.critical')}
                    </Badge>
                  ) : r.abnormal ? (
                    <Badge tone="warning">{t('clinical.orders.abnormal')}</Badge>
                  ) : null}{' '}
                  {r.value !== null ? (
                    <span dir="ltr" className="font-bold">
                      {r.value} {r.unit}
                    </span>
                  ) : null}
                  {r.valueText ? <span className="font-semibold">{r.valueText}</span> : null}
                  {r.reportText ? (
                    <p className="whitespace-pre-wrap text-slate-700">{r.reportText}</p>
                  ) : null}
                  {r.file ? (
                    <ClinicalFileLine file={r.file} />
                  ) : r.fileName ? (
                    <p className="text-xs text-slate-500">
                      {t('clinical.orders.attachment', { name: r.fileName })}
                    </p>
                  ) : null}
                  <p className="text-xs text-slate-500">
                    {t('clinical.orders.resultedBy', {
                      by: i18n.language === 'en' ? r.resultedByNameEn : r.resultedByNameAr,
                      at: formatDateTime(r.resultedAt, i18n.language),
                    })}
                    {r.acknowledgedAt
                      ? ` · ${t('clinical.orders.acknowledgedBy', {
                          by:
                            (i18n.language === 'en'
                              ? r.acknowledgedByNameEn
                              : r.acknowledgedByNameAr) ?? '',
                          at: formatDateTime(r.acknowledgedAt, i18n.language),
                        })}`
                      : null}
                  </p>
                </div>
              ) : null}
              {o.cancelReason ? (
                <p className="text-xs text-slate-500">
                  {t('clinical.common.reason')}: {o.cancelReason}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
      {resulting ? <ResultDialog order={resulting} onClose={() => setResulting(null)} /> : null}
    </>
  );
}
