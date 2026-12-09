import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { PageHeader } from '@/components/feedback/page-header';
import { FormField } from '@/components/forms/form-field';
import { SubmitButton } from '@/components/forms/submit-readiness';
import { formReadiness } from '@/components/forms/use-form-readiness';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DateInput } from '@/components/forms/date-input';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { PatientPicker, usePatient } from '@/features/patient-access/public';
import type { Schemas } from '@/lib/api/schema';
import { addDays, ageInYears, hospitalDate, isIsoDate } from '@/lib/dates/format';
import { createAdmission } from '../api/admissions.api';
import { BedPicker } from '../components/bed-picker';
import { useAdmissionCommand } from '../hooks/use-admission-command';
import {
  useAdmissionList,
  useAdmissionReference,
  usePatientPregnancies,
} from '../hooks/use-admission-queries';
import { bi } from '../utils/display';
import { useFieldErrorText } from '../utils/form-errors';

type Companion = Schemas['CompanionInput'];
const PHONE = /^01[0125][0-9]{8}$/;
const NATIONAL_ID = /^[23][0-9]{13}$/;
const emptyCompanion = (): Companion => ({
  fullNameAr: '',
  nationalId: null,
  phone: '',
  relationship: '',
});

/** Admission office: patient, doctor, reason, billing terms, companions and a vacant bed. */
export function NewAdmissionPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const errorText = useFieldErrorText();
  const [params] = useSearchParams();
  const reference = useAdmissionReference();
  const today = hospitalDate();
  const [patientId, setPatientId] = useState<string | null>(params.get('patientId'));
  const [admissionType, setType] = useState<Schemas['AdmissionType']>('inpatient');
  const [doctorId, setDoctor] = useState('');
  const [reason, setReason] = useState('');
  const [expected, setExpected] = useState(addDays(today, 2));
  const [clientId, setClient] = useState<string | null>(null);
  const [tierId, setTier] = useState<string | null>(null);
  const [payerName, setPayerName] = useState('');
  const [episodeId, setEpisode] = useState('');
  const [bedId, setBed] = useState('');
  const [companions, setCompanions] = useState<Companion[]>([]);
  const [override, setOverride] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const patient = usePatient(patientId ?? '');
  const pregnancies = usePatientPregnancies(
    patient.data?.sex === 'female' ? (patientId ?? null) : null,
  );
  const active = useAdmissionList({ q: patient.data?.mrn ?? '__none__' });
  const activeAdmission = patientId
    ? active.data?.find((a) => a.patientId === patientId && a.status !== 'discharged')
    : undefined;
  const isMinor = patient.data ? ageInYears(patient.data.birthDate, today) < 18 : false;
  const command = useAdmissionCommand({
    run: (body: Schemas['AdmissionInput'], key) => createAdmission(body, key),
    onDone: (data) => {
      const id = typeof data === 'string' ? data : data?.id;
      void navigate(id ? `/admissions/${id}` : '/admissions');
    },
  });
  const ref = reference.data;
  const client = clientId ?? ref?.defaultContractClientId ?? '';
  const tier = tierId ?? ref?.defaultPriceTierId ?? '';
  // Insurance and contract companies are typed by name (9 Dec); self-pay needs no name.
  const needsPayerName =
    (ref?.contractClients.find((c) => c.id === client)?.kind ?? 'self_pay') !== 'self_pay';

  const findErrors = () => {
    const next: Record<string, string> = {};
    if (!patientId) next.patientId = 'required';
    if (!doctorId) next.attendingDoctorId = 'required';
    if (reason.trim().length < 3) next.reason = reason.trim() ? 'too_short' : 'required';
    if (!expected) next.expectedDischargeDate = 'required';
    else if (!isIsoDate(expected)) next.expectedDischargeDate = 'invalid_format';
    else if (expected < today) next.expectedDischargeDate = 'out_of_range';
    else if (admissionType === 'day_case' && expected !== today)
      next.expectedDischargeDate = 'out_of_range';
    if (!bedId) next.bedId = 'required';
    if (needsPayerName && !payerName.trim()) next.payerName = 'required';
    companions.forEach((c, i) => {
      if (c.fullNameAr.trim().length < 2) next[`companions.${String(i)}.fullNameAr`] = 'required';
      if (!PHONE.test(c.phone)) next[`companions.${String(i)}.phone`] = 'invalid_format';
      if (c.nationalId && !NATIONAL_ID.test(c.nationalId))
        next[`companions.${String(i)}.nationalId`] = 'invalid_format';
      if (c.relationship.trim().length < 2)
        next[`companions.${String(i)}.relationship`] = 'required';
    });
    if (isMinor && override.trim().length < 5) next.guardianOverrideReason = 'required';
    return next;
  };
  const readiness = formReadiness(findErrors());

  const submit = () => {
    const next = findErrors();
    setErrors(next);
    if (Object.keys(next).length || !patientId) return;
    const episode = episodeId ? { type: 'pregnancy' as const, id: episodeId, label: null } : null;
    void command
      .submit({
        patientId,
        admissionType,
        attendingDoctorId: doctorId,
        reason: reason.trim(),
        expectedDischargeDate: expected,
        contractClientId: client,
        priceTierId: tier,
        payerName: needsPayerName ? payerName.trim() : null,
        episode,
        bedId,
        companions: companions.map((c) => ({
          ...c,
          fullNameAr: c.fullNameAr.trim(),
          relationship: c.relationship.trim(),
          nationalId: c.nationalId?.trim() || null,
        })),
        guardianOverrideReason: isMinor ? override.trim() : null,
      })
      .then((r) => {
        if (r.status === 'rejected')
          setErrors(Object.fromEntries(r.error.fieldErrors.map((f) => [f.field, f.code])));
      });
  };

  const setCompanion = (i: number, patch: Partial<Companion>) => {
    setCompanions((list) => list.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader title={t('admissions.form.title')} description={t('admissions.description')} />
      <Card>
        <CardContent className="pt-6">
          <form
            noValidate
            className="space-y-4"
            data-testid="admission-form"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <PatientPicker
              patientId={patientId}
              onChange={(id) => {
                setPatientId(id);
                setEpisode('');
              }}
              labels={{
                label: t('admissions.form.patient'),
                placeholder: t('admissions.form.patientPlaceholder'),
                noResults: t('admissions.form.noPatients'),
                change: t('admissions.form.change'),
                notActive: t('admissions.form.notActive'),
              }}
            />
            {errors.patientId ? (
              <p className="text-xs text-red-700">{errorText(errors.patientId)}</p>
            ) : null}
            {activeAdmission ? (
              <InlineAlert tone="warning" title={t('admissions.form.activeAdmission')}>
                <Link className="underline" to={`/admissions/${activeAdmission.id}`}>
                  {t('admissions.form.openActive')}
                </Link>
              </InlineAlert>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label={t('admissions.form.type')} required>
                <NativeSelect
                  value={admissionType}
                  onChange={(e) => {
                    const v = e.target.value === 'day_case' ? 'day_case' : 'inpatient';
                    setType(v);
                    if (v === 'day_case') setExpected(today);
                  }}
                >
                  <option value="inpatient">{t('admissions.types.inpatient')}</option>
                  <option value="day_case">{t('admissions.types.day_case')}</option>
                </NativeSelect>
              </FormField>
              <FormField
                label={t('admissions.form.doctor')}
                required
                error={errorText(errors.attendingDoctorId)}
              >
                <NativeSelect value={doctorId} onChange={(e) => setDoctor(e.target.value)}>
                  <option value="">{t('admissions.form.chooseDoctor')}</option>
                  {(ref?.doctors ?? []).map((d) => (
                    <option key={d.id} value={d.id}>
                      {bi(d.nameAr, d.nameEn, i18n.language)} ·{' '}
                      {bi(d.specialtyNameAr, d.specialtyNameEn, i18n.language)}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
              <FormField
                label={t('admissions.form.reason')}
                required
                className="sm:col-span-2"
                error={errorText(errors.reason)}
              >
                <Textarea
                  rows={2}
                  maxLength={1000}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </FormField>
              <FormField
                label={t('admissions.form.expectedDischarge')}
                required
                hint={admissionType === 'day_case' ? t('admissions.form.dayCaseHint') : undefined}
                error={errorText(errors.expectedDischargeDate)}
              >
                <DateInput value={expected} onChange={setExpected} />
              </FormField>
              {patient.data?.sex === 'female' ? (
                <FormField label={t('admissions.form.episode')} error={errorText(errors.episode)}>
                  <NativeSelect value={episodeId} onChange={(e) => setEpisode(e.target.value)}>
                    <option value="">{t('admissions.form.noEpisode')}</option>
                    {(pregnancies.data ?? [])
                      .filter((p) => p.episode.status === 'active')
                      .map(({ episode: p }) => (
                        <option key={p.id} value={p.id}>
                          {t('admissions.form.episodeLabel', { lmp: p.lmp ?? '—' })}
                        </option>
                      ))}
                  </NativeSelect>
                </FormField>
              ) : null}
              <FormField
                label={t('admissions.form.contractClient')}
                required
                hint={t('admissions.form.billingHint')}
              >
                <NativeSelect value={client} onChange={(e) => setClient(e.target.value)}>
                  {(ref?.contractClients ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {bi(c.nameAr, c.nameEn, i18n.language)}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
              {needsPayerName ? (
                <FormField
                  label={t('admissions.form.payerName')}
                  required
                  error={errorText(errors.payerName)}
                >
                  <Input
                    value={payerName}
                    maxLength={120}
                    autoComplete="off"
                    data-testid="payer-name"
                    onChange={(e) => setPayerName(e.target.value)}
                  />
                </FormField>
              ) : null}
              <FormField label={t('admissions.form.priceTier')} required>
                <NativeSelect value={tier} onChange={(e) => setTier(e.target.value)}>
                  {(ref?.priceTiers ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {bi(p.nameAr, p.nameEn, i18n.language)}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
            </div>

            {isMinor ? (
              <InlineAlert tone="warning" title={t('admissions.form.minorWarning')}>
                <p className="text-xs">{t('admissions.provisional', { id: 'J-04' })}</p>
                <FormField
                  label={t('admissions.form.guardianOverride')}
                  required
                  className="mt-2"
                  error={errorText(errors.guardianOverrideReason)}
                >
                  <Input
                    value={override}
                    maxLength={500}
                    onChange={(e) => setOverride(e.target.value)}
                  />
                </FormField>
              </InlineAlert>
            ) : null}

            <BedPicker
              value={bedId}
              onChange={setBed}
              includeNursery={patient.data ? ageInYears(patient.data.birthDate, today) < 1 : false}
              error={errorText(errors.bedId)}
            />

            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold text-slate-800">
                {t('admissions.form.companions')}
              </legend>
              {companions.map((c, i) => {
                const e = (f: string) => errorText(errors[`companions.${String(i)}.${f}`]);
                return (
                  <div
                    key={i}
                    className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-5"
                    data-testid="companion-row"
                  >
                    <FormField
                      label={t('admissions.form.companionName')}
                      required
                      className="sm:col-span-2"
                      error={e('fullNameAr')}
                    >
                      <Input
                        value={c.fullNameAr}
                        maxLength={120}
                        onChange={(ev) => setCompanion(i, { fullNameAr: ev.target.value })}
                      />
                    </FormField>
                    <FormField
                      label={t('admissions.form.companionPhone')}
                      required
                      error={e('phone')}
                    >
                      <Input
                        dir="ltr"
                        inputMode="tel"
                        value={c.phone}
                        maxLength={11}
                        onChange={(ev) => setCompanion(i, { phone: ev.target.value.trim() })}
                      />
                    </FormField>
                    <FormField
                      label={t('admissions.form.companionRelation')}
                      required
                      error={e('relationship')}
                    >
                      <Input
                        value={c.relationship}
                        maxLength={60}
                        onChange={(ev) => setCompanion(i, { relationship: ev.target.value })}
                      />
                    </FormField>
                    <FormField
                      label={t('admissions.form.companionNationalId')}
                      error={e('nationalId')}
                    >
                      <Input
                        dir="ltr"
                        inputMode="numeric"
                        value={c.nationalId ?? ''}
                        maxLength={14}
                        onChange={(ev) =>
                          setCompanion(i, { nationalId: ev.target.value.trim() || null })
                        }
                      />
                    </FormField>
                    <div className="sm:col-span-5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setCompanions((list) => list.filter((_, j) => j !== i))}
                      >
                        <Trash2 aria-hidden="true" />
                        {t('admissions.form.removeCompanion')}
                      </Button>
                    </div>
                  </div>
                );
              })}
              {companions.length < 3 ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setCompanions((list) => [...list, emptyCompanion()])}
                >
                  <Plus aria-hidden="true" />
                  {t('admissions.form.addCompanion')}
                </Button>
              ) : null}
            </fieldset>

            <MutationOutcomeAlert
              outcome={command.outcome}
              onVerify={() => void command.verify()}
              hideKinds={['validation']}
            />
            <div className="flex justify-end">
              <SubmitButton
                {...readiness}
                pending={command.isPending}
                pendingLabel={t('admissions.form.submitting')}
                disabled={command.isPending || command.isBlocked || Boolean(activeAdmission)}
                data-testid="submit-admission"
              >
                {t('admissions.form.submit')}
              </SubmitButton>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
