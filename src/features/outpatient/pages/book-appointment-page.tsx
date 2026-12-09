import { CalendarCheck } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { ErrorState } from '@/components/feedback/error-state';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { PageHeader } from '@/components/feedback/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { usePermission } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatDateTime, hospitalDate } from '@/lib/dates/format';
import { PatientPicker, usePatient } from '@/features/patient-access/public';
import { BookingConfirmation } from '../components/booking-confirmation';
import { ClinicEligibilityNotice } from '../components/clinic-eligibility-notice';
import { SlotPicker, type SlotChoice } from '../components/slot-picker';
import { useBookAppointment } from '../hooks/use-outpatient-mutations';
import { useOutpatientReference } from '../hooks/use-outpatient-queries';
import type { Appointment } from '../types/outpatient.types';
import { checkClinicEligibility, type EligibilityResult } from '../utils/clinic-eligibility';
import { doctorName, localName } from '../utils/display';

const SOURCES = ['reception', 'phone', 'walk_in'] as const;

export function BookAppointmentPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [params, setParams] = useSearchParams();
  const patientId = params.get('patientId');
  const ref = useOutpatientReference();
  const canOverbook = usePermission(PERMISSIONS.appointmentOverbook);
  const today = hospitalDate();
  const ids = {
    specialty: useId(),
    clinic: useId(),
    doctor: useId(),
    type: useId(),
    source: useId(),
    notes: useId(),
  };

  const [specialtyId, setSpecialtyId] = useState('');
  const [clinicId, setClinicId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [typeId, setTypeId] = useState('');
  const [from, setFrom] = useState(today);
  const [choice, setChoice] = useState<SlotChoice | null>(null);
  const [source, setSource] = useState<(typeof SOURCES)[number]>('reception');
  const [notes, setNotes] = useState('');
  const [booked, setBooked] = useState<Appointment | null>(null);
  const [slotTaken, setSlotTaken] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const patient = usePatient(patientId ?? '');
  const patientOk = patientId !== null && patient.data?.status === 'active';
  const book = useBookAppointment(setBooked);

  const clinics = ref.clinics.filter((c) => !specialtyId || c.specialtyId === specialtyId);
  const clinic = ref.clinics.find((c) => c.id === clinicId);
  // CL-07, CL-17: a clinic that does not accept this patient shows no doctors and no slots.
  const eligibility: EligibilityResult =
    clinic && patient.data
      ? checkClinicEligibility(clinic.eligibility, patient.data, today)
      : { ok: true };
  const doctors = eligibility.ok
    ? ref.doctors.filter((d) => clinicId !== '' && d.clinicIds.includes(clinicId))
    : [];
  const ready =
    patientOk &&
    eligibility.ok &&
    clinicId !== '' &&
    doctorId !== '' &&
    typeId !== '' &&
    choice !== null;

  const setPatient = (id: string | null) => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (id) next.set('patientId', id);
        else next.delete('patientId');
        return next;
      },
      { replace: true },
    );
  };

  const submit = async () => {
    setShowErrors(true);
    if (!ready || !patientId) return;
    setSlotTaken(false);
    const result = await book.submit({
      patientId,
      slotId: choice.slot.id,
      typeId,
      source,
      overbook: choice.overbook,
      notes: notes.trim() || null,
    });
    if (result.status === 'rejected' && result.error.code === 'SLOT_UNAVAILABLE') {
      setSlotTaken(true);
      setChoice(null);
    }
  };

  if (booked) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader title={t('outpatient.book.title')} />
        <BookingConfirmation
          appointment={booked}
          onBookAnother={() => {
            setBooked(null);
            setChoice(null);
            setNotes('');
            setShowErrors(false);
            book.reset();
            setPatient(null);
          }}
        />
      </div>
    );
  }

  const missing = (value: boolean) => showErrors && !value;

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader
        title={t('outpatient.book.title')}
        description={t('outpatient.book.description')}
      />
      {ref.error ? <ErrorState error={ref.error} onRetry={ref.refetch} /> : null}

      <Card>
        <CardHeader>
          <CardTitle>1. {t('outpatient.book.steps.patient')}</CardTitle>
        </CardHeader>
        <CardContent>
          <PatientPicker
            patientId={patientId}
            onChange={(id) => {
              setPatient(id);
            }}
            labels={{
              label: t('outpatient.patientPicker.label'),
              placeholder: t('outpatient.patientPicker.placeholder'),
              noResults: t('outpatient.patientPicker.noResults'),
              change: t('outpatient.patientPicker.change'),
              notActive: t('outpatient.patientPicker.notActive'),
            }}
          />
          {missing(patientOk) && !patientId ? (
            <p className="text-danger mt-1 text-sm">{t('patients.validation.required')}</p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>2. {t('outpatient.book.steps.clinic')}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-4">
          <div>
            <Label htmlFor={ids.specialty}>{t('outpatient.common.specialty')}</Label>
            <NativeSelect
              id={ids.specialty}
              className="mt-1"
              value={specialtyId}
              onChange={(e) => {
                setSpecialtyId(e.target.value);
                setClinicId('');
                setDoctorId('');
                setChoice(null);
              }}
            >
              <option value="">{t('outpatient.common.select')}</option>
              {ref.specialties.map((s) => (
                <option key={s.id} value={s.id}>
                  {localName(s, lang)}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div>
            <Label htmlFor={ids.clinic}>{t('outpatient.common.clinic')} *</Label>
            <NativeSelect
              id={ids.clinic}
              className="mt-1"
              required
              aria-invalid={missing(clinicId !== '') || undefined}
              value={clinicId}
              onChange={(e) => {
                setClinicId(e.target.value);
                setDoctorId('');
                setChoice(null);
              }}
            >
              <option value="">{t('outpatient.common.select')}</option>
              {clinics.map((c) => (
                <option key={c.id} value={c.id}>
                  {localName(c, lang)}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div>
            <Label htmlFor={ids.doctor}>{t('outpatient.common.doctor')} *</Label>
            <NativeSelect
              id={ids.doctor}
              className="mt-1"
              required
              disabled={clinicId === '' || !eligibility.ok}
              aria-invalid={missing(doctorId !== '') || undefined}
              value={doctorId}
              onChange={(e) => {
                setDoctorId(e.target.value);
                setChoice(null);
              }}
            >
              <option value="">{t('outpatient.common.select')}</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {doctorName(d, lang)}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div>
            <Label htmlFor={ids.type}>{t('outpatient.common.type')} *</Label>
            <NativeSelect
              id={ids.type}
              className="mt-1"
              required
              aria-invalid={missing(typeId !== '') || undefined}
              value={typeId}
              onChange={(e) => {
                setTypeId(e.target.value);
              }}
            >
              <option value="">{t('outpatient.common.select')}</option>
              {ref.types.map((type) => (
                <option key={type.id} value={type.id}>
                  {localName(type, lang)}
                </option>
              ))}
            </NativeSelect>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>3. {t('outpatient.book.steps.slot')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {slotTaken ? <InlineAlert tone="warning" title={t('outpatient.book.slotTaken')} /> : null}
          <ClinicEligibilityNotice result={eligibility} />
          {clinicId && doctorId && eligibility.ok ? (
            <SlotPicker
              clinicId={clinicId}
              doctorId={doctorId}
              from={from}
              onFromChange={(date) => {
                setFrom(date);
              }}
              minDate={today}
              selectedId={choice?.slot.id ?? null}
              onSelect={(c) => {
                setChoice(c);
                setSlotTaken(false);
              }}
              canOverbook={canOverbook}
            />
          ) : (
            <p className="text-sm text-slate-500">{t('outpatient.book.chooseSlot')}</p>
          )}
          {canOverbook ? (
            <p className="text-xs text-slate-500">{t('outpatient.book.overbookHint')}</p>
          ) : null}
          {missing(choice !== null) && clinicId && doctorId ? (
            <p className="text-danger text-sm">{t('outpatient.book.chooseSlot')}</p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>4. {t('outpatient.book.steps.confirm')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 md:grid-cols-[1fr_2fr]">
            <div>
              <Label htmlFor={ids.source}>{t('outpatient.book.source')}</Label>
              <NativeSelect
                id={ids.source}
                className="mt-1"
                value={source}
                onChange={(e) => {
                  setSource(SOURCES.find((s) => s === e.target.value) ?? 'reception');
                }}
              >
                {SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {t(`outpatient.book.sources.${s}`)}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div>
              <Label htmlFor={ids.notes}>{t('outpatient.book.notes')}</Label>
              <Textarea
                id={ids.notes}
                className="mt-1"
                rows={2}
                maxLength={500}
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                }}
              />
            </div>
          </div>
          {choice ? (
            <p className="text-sm" data-testid="booking-summary">
              <span className="font-semibold">{t('outpatient.book.summary')}:</span>{' '}
              {formatDateTime(choice.slot.startsAt, lang)}
              {choice.overbook ? ` · ${t('outpatient.common.overbook')}` : ''}
            </p>
          ) : null}
          <MutationOutcomeAlert
            outcome={book.outcome}
            onVerify={() => void book.verify()}
            hideKinds={slotTaken ? ['conflict'] : []}
          />
          <div className="flex justify-end">
            <Button
              size="lg"
              onClick={() => void submit()}
              disabled={book.isPending || book.isBlocked}
              aria-busy={book.isPending}
            >
              <CalendarCheck aria-hidden="true" />
              {book.isPending ? t('outpatient.book.submitting') : t('outpatient.book.submit')}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
