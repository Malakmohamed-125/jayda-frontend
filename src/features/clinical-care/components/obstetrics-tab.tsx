import { Baby, Printer } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RegisterNewbornButton } from '@/features/patient-access/public';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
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
import type { Schemas } from '@/lib/api/schema';
import { usePermission } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { robsonGroup } from '@/lib/clinical/robson';
import { eddFromLmp, gestationalWeeks } from '@/lib/clinical/scores';
import { formatDate, formatDateTime, hospitalDate, isIsoDate } from '@/lib/dates/format';
import { fromHospitalLocal, nowHospitalLocal } from '@/lib/dates/hospital-time';
import { createPregnancy, recordDelivery } from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';
import { useClinicalCommand } from '../hooks/use-clinical-command';
import { useClinicalReference, usePregnancies } from '../hooks/use-clinical-queries';
import { bi } from '../utils/display';
import { isInFuture } from '../utils/clinical-rules';
import { useFieldErrorText } from '../utils/form-errors';
import { ClinicalFileField } from './clinical-files';
import { NewbornFootprints } from './newborn-footprints';
import { ProvisionalNote } from './provisional-note';
import { NewbornPrint, RobsonPrint } from './delivery-print';

type Episode = Schemas['PregnancyEpisode'];
type DeliveryMode = Schemas['DeliveryCreate']['mode'];
type Presentation = Schemas['DeliveryCreate']['presentation'];
type LaborOnset = Schemas['DeliveryCreate']['laborOnset'];

const RESUS = ['tactile', 'ambu', 'intubation'] as const;
const int = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v) : NaN);

function PregnancyForm({ patientId, onClose }: { patientId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const errorText = useFieldErrorText();
  const [lmp, setLmp] = useState('');
  const [edd, setEdd] = useState('');
  const [gravida, setGravida] = useState('');
  const [para, setPara] = useState('');
  const [cs, setCs] = useState('0');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const command = useClinicalCommand({
    run: (body: Schemas['PregnancyCreate'], key) => createPregnancy(patientId, body, key),
    invalidate: [clinicalKeys.patient(patientId)],
    onDone: onClose,
  });
  const g = int(gravida);
  const p = int(para);
  const c = int(cs);
  const findErrors = () => {
    const next: Record<string, string> = {};
    if (!lmp && !edd) next.lmp = 'required';
    if (lmp && !isIsoDate(lmp)) next.lmp = 'invalid_format';
    else if (lmp && lmp > hospitalDate()) next.lmp = 'out_of_range';
    if (edd && !isIsoDate(edd)) next.edd = 'invalid_format';
    if (!Number.isInteger(g) || g < 1 || g > 30)
      next.gravida = gravida ? 'out_of_range' : 'required';
    if (!Number.isInteger(p) || p < 0 || p > 30) next.para = para ? 'out_of_range' : 'required';
    else if (Number.isInteger(g) && p >= g) next.para = 'out_of_range';
    if (!Number.isInteger(c) || c < 0 || c > 10 || (Number.isInteger(p) && c > p))
      next.previousCsCount = 'out_of_range';
    return next;
  };
  const readiness = formReadiness(findErrors());
  return (
    <form
      noValidate
      className="space-y-3"
      data-testid="pregnancy-form"
      onSubmit={(e) => {
        e.preventDefault();
        const next = findErrors();
        setErrors(next);
        if (Object.keys(next).length) return;
        void command
          .submit({
            lmp: lmp || null,
            edd: edd || (lmp ? eddFromLmp(lmp) : null),
            gravida: g,
            para: p,
            previousCsCount: c,
          })
          .then((r) => {
            if (r.status === 'rejected')
              setErrors(Object.fromEntries(r.error.fieldErrors.map((f) => [f.field, f.code])));
          });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-5">
        <FormField label={t('clinical.obstetrics.lmp')} error={errorText(errors.lmp)}>
          <DateInput
            value={lmp}
            onChange={(v) => {
              setLmp(v);
              if (isIsoDate(v)) setEdd(eddFromLmp(v));
            }}
          />
        </FormField>
        <FormField
          label={t('clinical.obstetrics.edd')}
          hint={lmp ? t('clinical.obstetrics.eddFromLmp') : undefined}
          error={errorText(errors.edd)}
        >
          <DateInput value={edd} onChange={setEdd} />
        </FormField>
        <FormField
          label={t('clinical.obstetrics.gravida')}
          required
          error={errorText(errors.gravida)}
        >
          <Input
            dir="ltr"
            inputMode="numeric"
            value={gravida}
            onChange={(e) => setGravida(e.target.value)}
          />
        </FormField>
        <FormField label={t('clinical.obstetrics.para')} required error={errorText(errors.para)}>
          <Input
            dir="ltr"
            inputMode="numeric"
            value={para}
            onChange={(e) => setPara(e.target.value)}
          />
        </FormField>
        <FormField
          label={t('clinical.obstetrics.previousCs')}
          required
          error={errorText(errors.previousCsCount)}
        >
          <Input dir="ltr" inputMode="numeric" value={cs} onChange={(e) => setCs(e.target.value)} />
        </FormField>
      </div>
      <MutationOutcomeAlert
        outcome={command.outcome}
        onVerify={() => void command.verify()}
        hideKinds={['validation']}
      />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('common.actions.cancel')}
        </Button>
        <SubmitButton
          {...readiness}
          pending={command.isPending}
          pendingLabel={t('common.states.saving')}
          disabled={command.isPending || command.isBlocked}
        >
          {t('clinical.obstetrics.savePregnancy')}
        </SubmitButton>
      </div>
    </form>
  );
}

interface NewbornDraft {
  sex: 'male' | 'female' | 'undetermined';
  weightG: string;
  apgar1: string;
  apgar5: string;
  apgar10: string;
  tactile: boolean;
  ambu: boolean;
  intubation: boolean;
  anomalies: string;
  pediatricianStaffId: string;
  footprintRight: Schemas['ClinicalFile'] | null;
  footprintLeft: Schemas['ClinicalFile'] | null;
}
const emptyNewborn = (): NewbornDraft => ({
  sex: 'undetermined',
  weightG: '',
  apgar1: '',
  apgar5: '',
  apgar10: '',
  tactile: false,
  ambu: false,
  intubation: false,
  anomalies: '',
  pediatricianStaffId: '',
  footprintRight: null,
  footprintLeft: null,
});

function DeliveryForm({ episode, onClose }: { episode: Episode; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const errorText = useFieldErrorText();
  const reference = useClinicalReference();
  const pediatricians = (reference.data?.staff ?? []).filter((s) =>
    s.roles.includes('pediatrician'),
  );
  const [deliveredAt, setDeliveredAt] = useState(nowHospitalLocal());
  const [mode, setMode] = useState<DeliveryMode>('svd');
  const [weeks, setWeeks] = useState(
    episode.lmp ? String(gestationalWeeks(episode.lmp, hospitalDate())) : '',
  );
  const [presentation, setPresentation] = useState<Presentation>('cephalic');
  const [laborOnset, setLaborOnset] = useState<LaborOnset>('spontaneous');
  const [fetusCount, setFetusCount] = useState(1);
  const [newborns, setNewborns] = useState<NewbornDraft[]>([emptyNewborn()]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploads, setUploads] = useState(0);
  const command = useClinicalCommand({
    run: (body: Schemas['DeliveryCreate'], key) => recordDelivery(episode.id, body, key),
    invalidate: [clinicalKeys.patient(episode.patientId)],
    onDone: onClose,
  });
  const w = int(weeks);
  const robson = Number.isInteger(w)
    ? robsonGroup({
        parity: episode.para,
        previousCsCount: episode.previousCsCount ?? 0,
        fetusCount,
        presentation,
        gestationalWeeks: w,
        laborOnset,
      })
    : null;
  const setBaby = (i: number, patch: Partial<NewbornDraft>) =>
    setNewborns((list) => list.map((n, j) => (i === j ? { ...n, ...patch } : n)));
  const findErrors = () => {
    const next: Record<string, string> = {};
    const at = fromHospitalLocal(deliveredAt);
    if (!at) next.deliveredAt = 'invalid_format';
    else if (isInFuture(at)) next.deliveredAt = 'out_of_range';
    if (!Number.isInteger(w) || w < 20 || w > 45)
      next.gestationalWeeks = weeks ? 'out_of_range' : 'required';
    if (laborOnset === 'pre_labor_cs' && !mode.startsWith('cs_')) next.mode = 'mismatch';
    newborns.forEach((n, i) => {
      const wg = int(n.weightG);
      if (!Number.isInteger(wg) || wg < 200 || wg > 7000)
        next[`newborns.${i}.weightG`] = n.weightG ? 'out_of_range' : 'required';
      (['apgar1', 'apgar5'] as const).forEach((k) => {
        const v = int(n[k]);
        if (!Number.isInteger(v) || v > 10)
          next[`newborns.${i}.${k}`] = n[k] ? 'out_of_range' : 'required';
      });
      if (n.apgar10 && (!Number.isInteger(int(n.apgar10)) || int(n.apgar10) > 10))
        next[`newborns.${i}.apgar10`] = 'out_of_range';
    });
    return next;
  };
  const readiness = formReadiness(findErrors());
  const submit = () => {
    const next = findErrors();
    const at = fromHospitalLocal(deliveredAt);
    setErrors(next);
    if (Object.keys(next).length || !at) return;
    void command
      .submit({
        deliveredAt: at,
        mode,
        gestationalWeeks: w,
        presentation,
        laborOnset,
        fetusCount,
        newborns: newborns.map((n) => ({
          bornAt: at,
          sex: n.sex,
          weightG: int(n.weightG),
          apgar1: int(n.apgar1),
          apgar5: int(n.apgar5),
          apgar10: n.apgar10 ? int(n.apgar10) : null,
          resuscitation: { tactile: n.tactile, ambu: n.ambu, intubation: n.intubation },
          anomalies: n.anomalies.trim() || null,
          pediatricianStaffId: n.pediatricianStaffId || null,
          footprintRightFileId: n.footprintRight?.id ?? null,
          footprintLeftFileId: n.footprintLeft?.id ?? null,
        })),
      })
      .then((r) => {
        if (r.status === 'rejected')
          setErrors(Object.fromEntries(r.error.fieldErrors.map((f) => [f.field, f.code])));
      });
  };
  return (
    <form
      noValidate
      className="space-y-4"
      data-testid="delivery-form"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <FormField
          label={t('clinical.obstetrics.deliveredAt')}
          required
          error={errorText(errors.deliveredAt)}
        >
          <Input
            type="datetime-local"
            value={deliveredAt}
            onChange={(e) => setDeliveredAt(e.target.value)}
          />
        </FormField>
        <FormField label={t('clinical.obstetrics.mode')} error={errorText(errors.mode)}>
          <NativeSelect value={mode} onChange={(e) => setMode(e.target.value as DeliveryMode)}>
            {(['svd', 'assisted_vaginal', 'cs_elective', 'cs_emergency'] as const).map((m) => (
              <option key={m} value={m}>
                {t(`clinical.obstetrics.modes.${m}`)}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField
          label={t('clinical.obstetrics.gestationalWeeks')}
          required
          error={errorText(errors.gestationalWeeks)}
        >
          <Input
            dir="ltr"
            inputMode="numeric"
            value={weeks}
            onChange={(e) => setWeeks(e.target.value)}
          />
        </FormField>
        <FormField label={t('clinical.obstetrics.presentation')}>
          <NativeSelect
            value={presentation}
            onChange={(e) => setPresentation(e.target.value as Presentation)}
          >
            {(['cephalic', 'breech', 'transverse_oblique'] as const).map((p) => (
              <option key={p} value={p}>
                {t(`clinical.obstetrics.presentations.${p}`)}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField label={t('clinical.obstetrics.laborOnset')}>
          <NativeSelect
            value={laborOnset}
            onChange={(e) => setLaborOnset(e.target.value as LaborOnset)}
          >
            {(['spontaneous', 'induced', 'pre_labor_cs'] as const).map((l) => (
              <option key={l} value={l}>
                {t(`clinical.obstetrics.onsets.${l}`)}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField label={t('clinical.obstetrics.fetusCount')}>
          <NativeSelect
            value={String(fetusCount)}
            onChange={(e) => {
              const n = Number(e.target.value);
              setFetusCount(n);
              setNewborns((list) => Array.from({ length: n }, (_, i) => list[i] ?? emptyNewborn()));
            }}
          >
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </NativeSelect>
        </FormField>
      </div>
      <div className="flex flex-wrap items-center gap-2" data-testid="robson-preview">
        <span className="text-sm font-semibold">{t('clinical.obstetrics.robson')}:</span>
        {robson ? (
          <Badge tone="primary">{t('clinical.obstetrics.robsonGroup', { group: robson })}</Badge>
        ) : (
          <span>—</span>
        )}
        <ProvisionalNote assumption="C-41" />
      </div>
      {newborns.map((n, i) => (
        <fieldset
          key={i}
          className="space-y-3 rounded-lg border border-slate-200 p-3"
          data-testid="newborn-fieldset"
        >
          <legend className="flex items-center gap-1 px-1 text-sm font-semibold">
            <Baby aria-hidden="true" className="size-4" />
            {t('clinical.obstetrics.newborn', { n: i + 1 })}
          </legend>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <FormField label={t('clinical.obstetrics.sex')}>
              <NativeSelect
                value={n.sex}
                onChange={(e) => setBaby(i, { sex: e.target.value as NewbornDraft['sex'] })}
              >
                {(['male', 'female', 'undetermined'] as const).map((s) => (
                  <option key={s} value={s}>
                    {t(`clinical.obstetrics.sexes.${s}`)}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField
              label={t('clinical.obstetrics.weightG')}
              required
              error={errorText(errors[`newborns.${i}.weightG`])}
            >
              <Input
                dir="ltr"
                inputMode="numeric"
                value={n.weightG}
                onChange={(e) => setBaby(i, { weightG: e.target.value })}
              />
            </FormField>
            {(['apgar1', 'apgar5', 'apgar10'] as const).map((k) => (
              <FormField
                key={k}
                label={t(`clinical.obstetrics.${k}`)}
                required={k !== 'apgar10'}
                error={errorText(errors[`newborns.${i}.${k}`])}
              >
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  value={n[k]}
                  onChange={(e) => setBaby(i, { [k]: e.target.value })}
                />
              </FormField>
            ))}
            <FormField label={t('clinical.obstetrics.pediatrician')}>
              <NativeSelect
                value={n.pediatricianStaffId}
                onChange={(e) => setBaby(i, { pediatricianStaffId: e.target.value })}
              >
                <option value="">—</option>
                {pediatricians.map((s) => (
                  <option key={s.id} value={s.id}>
                    {bi(s, i18n.language)}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            <span className="font-medium">{t('clinical.obstetrics.resuscitation')}:</span>
            {(['tactile', 'ambu', 'intubation'] as const).map((k) => (
              <label key={k} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={n[k]}
                  onChange={(e) => setBaby(i, { [k]: e.target.checked })}
                />
                {t(`clinical.obstetrics.resus.${k}`)}
              </label>
            ))}
          </div>
          <FormField label={t('clinical.obstetrics.anomalies')}>
            <Input
              value={n.anomalies}
              maxLength={500}
              onChange={(e) => setBaby(i, { anomalies: e.target.value })}
            />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            {(['right', 'left'] as const).map((side) => {
              const key = side === 'right' ? 'footprintRight' : 'footprintLeft';
              return (
                <FormField key={side} label={t(`clinical.obstetrics.footprint.${side}`)}>
                  <ClinicalFileField
                    purpose="newborn_footprint"
                    patientId={episode.patientId}
                    value={n[key]}
                    onChange={(file) => setBaby(i, { [key]: file })}
                    onBusyChange={(busy) => setUploads((c) => c + (busy ? 1 : -1))}
                    capture
                    testId={`newborn-${i}-footprint-${side}`}
                  />
                </FormField>
              );
            })}
          </div>
        </fieldset>
      ))}
      <p className="text-xs text-slate-500">{t('clinical.obstetrics.newbornRegistrationDep')}</p>
      <MutationOutcomeAlert
        outcome={command.outcome}
        onVerify={() => void command.verify()}
        hideKinds={['validation']}
      />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('common.actions.cancel')}
        </Button>
        <SubmitButton
          {...readiness}
          pending={command.isPending}
          pendingLabel={t('common.states.saving')}
          disabled={command.isPending || command.isBlocked || uploads > 0}
        >
          {t('clinical.obstetrics.saveDelivery')}
        </SubmitButton>
      </div>
    </form>
  );
}

export function ObstetricsTab({ encounter }: { encounter: Schemas['Encounter'] }) {
  const { t, i18n } = useTranslation();
  const canWrite = usePermission(PERMISSIONS.obstetricsWrite) && encounter.status === 'open';
  const pregnancies = usePregnancies(encounter.patientId);
  const [mode, setMode] = useState<string>('none');
  const [printing, setPrinting] = useState<
    | { kind: 'robson'; delivery: Schemas['Delivery'] }
    | { kind: 'newborn'; delivery: Schemas['Delivery']; newborn: Schemas['Newborn'] }
    | null
  >(null);
  const mother = { nameAr: encounter.patientNameAr, mrn: encounter.patientMrn };
  const list = pregnancies.data ?? [];
  const hasActive = list.some((p) => p.episode.status === 'active');
  return (
    <div className="space-y-4">
      {canWrite && !hasActive && mode === 'none' ? (
        <Button onClick={() => setMode('pregnancy')}>
          {t('clinical.obstetrics.newPregnancy')}
        </Button>
      ) : null}
      {mode === 'pregnancy' ? (
        <Card>
          <CardHeader>
            <CardTitle>{t('clinical.obstetrics.newPregnancy')}</CardTitle>
          </CardHeader>
          <CardContent>
            <PregnancyForm patientId={encounter.patientId} onClose={() => setMode('none')} />
          </CardContent>
        </Card>
      ) : null}
      {pregnancies.isPending ? (
        <Skeleton className="h-32" />
      ) : pregnancies.isError ? (
        <ErrorState error={pregnancies.error} onRetry={() => void pregnancies.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState title={t('clinical.obstetrics.empty')} />
      ) : (
        list.map(({ episode, deliveries }) => (
          <Card key={episode.id} data-testid="pregnancy-card">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                {t('clinical.obstetrics.pregnancy')}
                <Badge tone={episode.status === 'active' ? 'success' : 'neutral'}>
                  {t(`clinical.obstetrics.status.${episode.status}`)}
                </Badge>
              </CardTitle>
              {canWrite && episode.status === 'active' && mode !== episode.id ? (
                <Button onClick={() => setMode(episode.id)}>
                  {t('clinical.obstetrics.recordDelivery')}
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p>
                {t('clinical.obstetrics.gp', {
                  g: episode.gravida,
                  p: episode.para,
                  cs: episode.previousCsCount ?? 0,
                })}
                {episode.lmp
                  ? ` · ${t('clinical.obstetrics.lmp')}: ${formatDate(episode.lmp, i18n.language)}`
                  : ''}
                {episode.edd
                  ? ` · ${t('clinical.obstetrics.edd')}: ${formatDate(episode.edd, i18n.language)}`
                  : ''}
                {episode.lmp && episode.status === 'active'
                  ? ` · ${t('clinical.banner.gestation', { weeks: gestationalWeeks(episode.lmp, hospitalDate()) })}`
                  : ''}
              </p>
              {mode === episode.id ? (
                <DeliveryForm episode={episode} onClose={() => setMode('none')} />
              ) : null}
              {deliveries.map((d) => (
                <div
                  key={d.id}
                  className="rounded-lg border border-slate-200 p-3"
                  data-testid="delivery"
                >
                  <p className="font-semibold">
                    {t(`clinical.obstetrics.modes.${d.mode}`)} ·{' '}
                    {formatDateTime(d.deliveredAt, i18n.language)} ·{' '}
                    {t('clinical.obstetrics.weeksShort', { weeks: d.gestationalWeeks })} ·{' '}
                    <Badge tone="primary">
                      {t('clinical.obstetrics.robsonGroup', { group: d.robsonGroup })}
                    </Badge>
                  </p>
                  <p className="text-sm text-slate-600">
                    {t('clinical.obstetrics.presentation')}:{' '}
                    {t(`clinical.obstetrics.presentations.${d.presentation}`)} ·{' '}
                    {t('clinical.obstetrics.laborOnset')}:{' '}
                    {t(`clinical.obstetrics.onsets.${d.laborOnset}`)} · {d.recordedByNameAr}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-2 print:hidden">
                    <Button
                      size="sm"
                      variant="ghost"
                      data-testid="print-robson"
                      onClick={() => setPrinting({ kind: 'robson', delivery: d })}
                    >
                      <Printer aria-hidden="true" />
                      {t('clinical.obstetrics.printRobson')}
                    </Button>
                  </div>
                  {d.indicationNotes ? (
                    <p className="text-sm" data-testid="delivery-indication">
                      {t('clinical.obstetrics.indicationNotes')}: {d.indicationNotes}
                    </p>
                  ) : null}
                  <ul className="mt-2 space-y-1">
                    {d.newborns.map((n, i) => (
                      <li key={n.id} className="flex flex-wrap items-center gap-x-2">
                        <span>
                          {t('clinical.obstetrics.newborn', { n: i + 1 })}:{' '}
                          {t(`clinical.obstetrics.sexes.${n.sex}`)} ·{' '}
                          <span dir="ltr">{n.weightG} g</span> · Apgar{' '}
                          <span dir="ltr">
                            {n.apgar1}/{n.apgar5}
                            {n.apgar10 !== null ? `/${n.apgar10}` : ''}
                          </span>
                          {n.anomalies
                            ? ` · ${t('clinical.obstetrics.anomalies')}: ${n.anomalies}`
                            : ''}
                          {RESUS.some((k) => n.resuscitation[k])
                            ? ` · ${t('clinical.obstetrics.resuscitation')}: ${RESUS.filter(
                                (k) => n.resuscitation[k],
                              )
                                .map((k) => t(`clinical.obstetrics.resus.${k}`))
                                .join('، ')}`
                            : ''}
                          {n.pediatricianNameAr
                            ? ` · ${t('clinical.obstetrics.pediatrician')}: ${n.pediatricianNameAr}`
                            : ''}
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="print:hidden"
                          data-testid="print-newborn"
                          onClick={() => setPrinting({ kind: 'newborn', delivery: d, newborn: n })}
                        >
                          <Printer aria-hidden="true" />
                          {t('clinical.obstetrics.printNewborn')}
                        </Button>
                        <RegisterNewbornButton
                          deliveryId={d.id}
                          newbornId={n.id}
                          newbornPatientId={n.newbornPatientId}
                        />
                        <NewbornFootprints
                          newborn={n}
                          motherId={episode.patientId}
                          canWrite={canWrite}
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </CardContent>
          </Card>
        ))
      )}
      {printing?.kind === 'robson' ? (
        <RobsonPrint
          delivery={printing.delivery}
          mother={mother}
          onClose={() => setPrinting(null)}
        />
      ) : null}
      {printing?.kind === 'newborn' ? (
        <NewbornPrint
          delivery={printing.delivery}
          newborn={printing.newborn}
          mother={mother}
          onClose={() => setPrinting(null)}
        />
      ) : null}
    </div>
  );
}
