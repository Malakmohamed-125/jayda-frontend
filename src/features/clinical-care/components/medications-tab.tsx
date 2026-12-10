import { AlertTriangle, Clock, Pill, StopCircle } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { FormField } from '@/components/forms/form-field';
import { SubmitButton } from '@/components/forms/submit-readiness';
import { formReadiness } from '@/components/forms/use-form-readiness';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DateInput } from '@/components/forms/date-input';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import type { Schemas } from '@/lib/api/schema';
import { usePermission } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatDateTime, formatTime, hospitalDate } from '@/lib/dates/format';
import { fromHospitalLocal, nowHospitalLocal } from '@/lib/dates/hospital-time';
import { createMedicationOrder, stopMedicationOrder } from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';
import { useClinicalCommand } from '../hooks/use-clinical-command';
import { useClinicalReference, useMedicationChart } from '../hooks/use-clinical-queries';
import { ADMIN_TONE, labelOf } from '../utils/display';
import { isOverdue } from '../utils/clinical-rules';
import { useFieldErrorText } from '../utils/form-errors';
import { AdministerDialog } from './administer-dialog';
import { ProvisionalNote } from './provisional-note';
import { ReasonDialog } from './reason-dialog';

type Reference = Schemas['ClinicalReference'];
type MedOrder = Schemas['MedicationOrder'];
type Dose = Schemas['MedicationAdministration'];

const chartScope = (encounterId: string) => [...clinicalKeys.all, 'medication-chart', encounterId];

function MedicationOrderForm({
  encounter,
  reference,
}: {
  encounter: Schemas['Encounter'];
  reference: Reference;
}) {
  const { t, i18n } = useTranslation();
  const errorText = useFieldErrorText();
  const [itemCode, setItemCode] = useState('');
  const [dose, setDose] = useState('');
  const [route, setRoute] = useState<Schemas['MedicationRoute']>('PO');
  const [frequencyCode, setFrequencyCode] = useState('');
  const [prnIndication, setPrnIndication] = useState('');
  const [startsAt, setStartsAt] = useState(nowHospitalLocal());
  const [stopsAt, setStopsAt] = useState('');
  const [instructions, setInstructions] = useState('');
  const [override, setOverride] = useState('');
  const [warnings, setWarnings] = useState<Schemas['Problem']['warnings']>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const item = reference.medications.find((m) => m.code === itemCode);
  const prn = frequencyCode === 'PRN';
  const command = useClinicalCommand({
    run: (body: Schemas['MedicationOrderCreate'], key) =>
      createMedicationOrder(encounter.id, body, key),
    invalidate: [chartScope(encounter.id)],
    onDone: () => {
      setItemCode('');
      setDose('');
      setFrequencyCode('');
      setPrnIndication('');
      setInstructions('');
      setStopsAt('');
      setOverride('');
      setWarnings([]);
    },
  });

  const findErrors = () => {
    const next: Record<string, string> = {};
    if (!item) next.itemCode = 'required';
    const n = Number(dose);
    if (dose.trim() === '') next.dose = 'required';
    else if (!Number.isFinite(n) || n <= 0) next.dose = 'out_of_range';
    if (!frequencyCode) next.frequencyCode = 'required';
    if (prn && prnIndication.trim().length === 0) next.prnIndication = 'required';
    const start = fromHospitalLocal(startsAt);
    if (!start) next.startsAt = 'invalid_format';
    const stop = stopsAt ? fromHospitalLocal(stopsAt) : null;
    if (stopsAt && !stop) next.stopsAt = 'invalid_format';
    if (start && stop && stop <= start) next.stopsAt = 'out_of_range';
    if (warnings?.length && override.trim().length < 3) next.override = 'required';
    return next;
  };
  const readiness = formReadiness(findErrors());

  const submit = async () => {
    const n = Number(dose);
    const start = fromHospitalLocal(startsAt);
    const stop = stopsAt ? fromHospitalLocal(stopsAt) : null;
    const next = findErrors();
    setErrors(next);
    if (Object.keys(next).length || !item || !start) return;
    const result = await command.submit({
      itemCode: item.code,
      dose: n,
      route,
      frequencyCode,
      prn,
      prnIndication: prn ? prnIndication.trim() : null,
      startsAt: start,
      stopsAt: stop,
      instructions: instructions.trim() || null,
      allergyOverrideReason: warnings?.length ? override.trim() : null,
    });
    if (result.status === 'rejected') {
      if (result.error.code === 'ALLERGY_WARNING') setWarnings(result.error.warnings);
      else setErrors(Object.fromEntries(result.error.fieldErrors.map((f) => [f.field, f.code])));
    }
  };

  return (
    <form
      noValidate
      className="space-y-3"
      data-testid="medication-order-form"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FormField label={t('clinical.meds.item')} required error={errorText(errors.itemCode)}>
          <NativeSelect
            value={itemCode}
            onChange={(e) => {
              setItemCode(e.target.value);
              setWarnings([]);
              const picked = reference.medications.find((m) => m.code === e.target.value);
              if (picked) setRoute(picked.defaultRoute);
            }}
          >
            <option value="">{t('clinical.common.select')}</option>
            {reference.medications.map((m) => (
              <option key={m.code} value={m.code}>
                {(i18n.language === 'en' ? m.nameEn : m.nameAr) + ` ${m.strength} (${m.form})`}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField
          label={`${t('clinical.meds.dose')}${item ? ` (${item.doseUnit})` : ''}`}
          required
          error={errorText(errors.dose)}
        >
          <Input
            dir="ltr"
            inputMode="decimal"
            value={dose}
            onChange={(e) => setDose(e.target.value)}
          />
        </FormField>
        <FormField label={t('clinical.meds.route')}>
          <NativeSelect
            value={route}
            onChange={(e) => setRoute(e.target.value as Schemas['MedicationRoute'])}
          >
            {reference.routes.map((r) => (
              <option key={r} value={r}>
                {t(`clinical.meds.routes.${r}`)}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField
          label={t('clinical.meds.frequency')}
          required
          error={errorText(errors.frequencyCode)}
        >
          <NativeSelect value={frequencyCode} onChange={(e) => setFrequencyCode(e.target.value)}>
            <option value="">{t('clinical.common.select')}</option>
            {reference.frequencies.map((f) => (
              <option key={f.code} value={f.code}>
                {labelOf(f, i18n.language)}
                {f.times.length ? ` (${f.times.join(', ')})` : ''}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        {prn ? (
          <FormField
            label={t('clinical.meds.prnIndication')}
            required
            error={errorText(errors.prnIndication)}
          >
            <Input
              value={prnIndication}
              maxLength={200}
              onChange={(e) => setPrnIndication(e.target.value)}
            />
          </FormField>
        ) : null}
        <FormField label={t('clinical.meds.startsAt')} required error={errorText(errors.startsAt)}>
          <Input
            type="datetime-local"
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
          />
        </FormField>
        <FormField label={t('clinical.meds.stopsAt')} error={errorText(errors.stopsAt)}>
          <Input
            type="datetime-local"
            value={stopsAt}
            onChange={(e) => setStopsAt(e.target.value)}
          />
        </FormField>
        <FormField label={t('clinical.meds.instructions')} className="sm:col-span-2">
          <Textarea
            rows={1}
            maxLength={500}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
          />
        </FormField>
      </div>
      {warnings?.length ? (
        <div className="space-y-2" data-testid="allergy-warning">
          <InlineAlert tone="danger" title={t('clinical.meds.allergyWarning')}>
            <ul className="list-disc ps-5">
              {warnings.map((w) => (
                <li key={w.detail}>{w.detail}</li>
              ))}
            </ul>
          </InlineAlert>
          <FormField
            label={t('clinical.meds.overrideReason')}
            required
            error={errors.override ? t('clinical.common.reasonRequired') : undefined}
          >
            <Textarea
              rows={2}
              maxLength={500}
              value={override}
              onChange={(e) => setOverride(e.target.value)}
            />
          </FormField>
          <ProvisionalNote assumption="C-32" />
        </div>
      ) : null}
      <MutationOutcomeAlert
        outcome={command.outcome}
        onVerify={() => void command.verify()}
        hideKinds={['validation']}
      />
      <div className="flex justify-end">
        <SubmitButton
          {...readiness}
          variant={warnings?.length ? 'danger' : 'primary'}
          pending={command.isPending}
          pendingLabel={t('common.states.saving')}
          disabled={command.isPending || command.isBlocked}
        >
          {warnings?.length ? t('clinical.meds.orderAnyway') : t('clinical.meds.order')}
        </SubmitButton>
      </div>
    </form>
  );
}

function StopButton({ order, encounterId }: { order: MedOrder; encounterId: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const command = useClinicalCommand({
    run: (reason: string, key) =>
      stopMedicationOrder(order.id, { rowVersion: order.rowVersion, reason }, key),
    invalidate: [chartScope(encounterId)],
  });
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        <StopCircle aria-hidden="true" />
        {t('clinical.meds.stop')}
      </Button>
      {open ? (
        <ReasonDialog
          title={t('clinical.meds.stopTitle')}
          label={t('clinical.common.reason')}
          submitLabel={t('clinical.meds.stop')}
          destructive
          command={command}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function DoseChip({
  dose,
  overdueMinutes,
  onClick,
}: {
  dose: Dose;
  overdueMinutes: number;
  onClick?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const overdue = isOverdue(dose, overdueMinutes);
  const time = dose.scheduledAt
    ? formatTime(dose.scheduledAt, i18n.language)
    : formatTime(dose.givenAt ?? '', i18n.language);
  const label = `${time} ${overdue ? t('clinical.meds.overdue') : t(`clinical.meds.adminStatus.${dose.status}`)}`;
  const content = (
    <Badge tone={overdue ? 'danger' : ADMIN_TONE[dose.status]}>
      {overdue ? <Clock aria-hidden="true" className="size-3" /> : null}
      <span dir="ltr">{time}</span>
      <span>
        {overdue ? t('clinical.meds.overdue') : t(`clinical.meds.adminStatus.${dose.status}`)}
      </span>
      {dose.status === 'given' && !dose.barcodeConfirmed ? (
        <AlertTriangle aria-hidden="true" className="size-3" />
      ) : null}
    </Badge>
  );
  // 10 Dec: the reason for a held, refused or missed dose is visible, not only on hover.
  if (!onClick)
    return (
      <span className="inline-flex flex-col items-start gap-0.5" data-testid="dose-recorded">
        {content}
        {dose.reason && dose.status !== 'given' ? (
          <span className="max-w-[14rem] text-xs text-slate-700" data-testid="dose-reason">
            {t('clinical.common.reason')}: {dose.reason}
          </span>
        ) : null}
      </span>
    );
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="rounded-full focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:outline-none"
      data-testid="dose-chip"
    >
      {content}
    </button>
  );
}

export function MedicationsTab({ encounter }: { encounter: Schemas['Encounter'] }) {
  const { t, i18n } = useTranslation();
  const canOrder = usePermission(PERMISSIONS.medicationOrder);
  const canGive = usePermission(PERMISSIONS.medicationAdminister);
  const reference = useClinicalReference();
  const [date, setDate] = useState(hospitalDate());
  const chart = useMedicationChart(encounter.id, date);
  const [giving, setGiving] = useState<{ order: MedOrder; dose: Dose | null } | null>(null);
  const open = encounter.status === 'open';
  const overdueMinutes = reference.data?.medicationOverdueMinutes ?? 60;
  return (
    <div className="space-y-4">
      {canOrder && open && reference.data ? (
        <Card>
          <CardHeader>
            <CardTitle>{t('clinical.meds.new')}</CardTitle>
          </CardHeader>
          <CardContent>
            <MedicationOrderForm encounter={encounter} reference={reference.data} />
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>{t('clinical.meds.chart')}</CardTitle>
          <div className="flex items-center gap-2">
            <ProvisionalNote assumption="C-31" />
            <DateInput
              className="w-40"
              aria-label={t('clinical.meds.chartDate')}
              value={date}
              onChange={(v) => {
                if (/^\d{4}-\d{2}-\d{2}$/.test(v)) setDate(v);
              }}
            />
          </div>
        </CardHeader>
        <CardContent>
          {chart.isPending ? (
            <Skeleton className="h-32" />
          ) : chart.isError ? (
            <ErrorState error={chart.error} onRetry={() => void chart.refetch()} />
          ) : chart.data.orders.length === 0 ? (
            <EmptyState title={t('clinical.meds.empty')} />
          ) : (
            <ul className="divide-y divide-slate-100" data-testid="medication-chart">
              {chart.data.orders.map((o) => {
                const doses = chart.data.administrations
                  .filter((a) => a.orderId === o.id)
                  .sort((a, b) =>
                    (a.scheduledAt ?? a.givenAt ?? '').localeCompare(
                      b.scheduledAt ?? b.givenAt ?? '',
                    ),
                  );
                const freq = reference.data?.frequencies.find((f) => f.code === o.frequencyCode);
                const item = reference.data?.medications.find((m) => m.code === o.itemCode);
                const active = o.status === 'active';
                return (
                  <li key={o.id} className="space-y-2 py-3" data-testid="medication-row">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <Pill aria-hidden="true" className="size-4 text-slate-400" />
                      <span className={active ? 'font-semibold' : 'text-slate-400 line-through'}>
                        {i18n.language === 'en' ? o.itemNameEn : o.itemNameAr}
                      </span>
                      <span dir="ltr">
                        {o.dose} {o.doseUnit} {o.route}
                      </span>
                      <Badge tone="neutral">
                        {freq ? labelOf(freq, i18n.language) : o.frequencyCode}
                      </Badge>
                      {o.prn && o.prnIndication ? (
                        <span className="text-slate-600">({o.prnIndication})</span>
                      ) : null}
                      {!active ? <Badge tone="neutral">{t('clinical.meds.stopped')}</Badge> : null}
                      {o.allergyOverrideReason ? (
                        <Badge tone="danger">{t('clinical.meds.overridden')}</Badge>
                      ) : null}
                      <span className="ms-auto flex gap-1">
                        {canGive && open && active && o.prn ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setGiving({ order: o, dose: null })}
                          >
                            {t('clinical.meds.givePrn')}
                          </Button>
                        ) : null}
                        {canOrder && open && active ? (
                          <StopButton order={o} encounterId={encounter.id} />
                        ) : null}
                      </span>
                    </div>
                    {o.instructions ? (
                      <p className="text-xs text-slate-600">{o.instructions}</p>
                    ) : null}
                    <p className="text-xs text-slate-500">
                      {t('clinical.meds.orderedBy', {
                        by: i18n.language === 'en' ? o.orderedByNameEn : o.orderedByNameAr,
                        at: formatDateTime(o.orderedAt, i18n.language),
                      })}
                      {o.stopReason ? ` · ${t('clinical.common.reason')}: ${o.stopReason}` : ''}
                    </p>
                    {doses.length ? (
                      <div className="flex flex-wrap gap-2">
                        {doses.map((d) => (
                          <DoseChip
                            key={d.id}
                            dose={d}
                            overdueMinutes={overdueMinutes}
                            onClick={
                              canGive && open && d.status === 'due'
                                ? () => setGiving({ order: o, dose: d })
                                : undefined
                            }
                          />
                        ))}
                      </div>
                    ) : null}
                    {giving?.order.id === o.id ? (
                      <AdministerDialog
                        order={o}
                        dose={giving.dose}
                        item={item}
                        onClose={() => setGiving(null)}
                      />
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
