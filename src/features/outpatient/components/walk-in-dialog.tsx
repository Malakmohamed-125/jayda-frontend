import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { SubmitButton } from '@/components/forms/submit-readiness';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { PatientPicker, usePatient } from '@/features/patient-access/public';
import { hospitalDate } from '@/lib/dates/format';
import { useAddWalkIn } from '../hooks/use-outpatient-mutations';
import { checkClinicEligibility, type EligibilityResult } from '../utils/clinic-eligibility';
import { ClinicEligibilityNotice } from './clinic-eligibility-notice';
import { VisitBillingFields } from './visit-billing-fields';
import {
  emptyVisitBilling,
  useVisitBilling,
  type VisitBillingValue,
} from '../hooks/use-visit-billing';
import type { Clinic, Doctor } from '../types/outpatient.types';
import { doctorName, localName } from '../utils/display';

/** Walk-in arrival without an appointment (FAP Module 8). Identity check is mandatory (A-04). */
export function WalkInDialog({
  clinics,
  doctors,
  onClose,
}: {
  clinics: Clinic[];
  doctors: Doctor[];
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const ids = { clinic: useId(), doctor: useId() };
  const [patientId, setPatientId] = useState<string | null>(null);
  const [clinicId, setClinicId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [billingValue, setBilling] = useState<VisitBillingValue>(emptyVisitBilling);
  const billing = useVisitBilling(billingValue);
  const patient = usePatient(patientId ?? '');
  const unverified = patient.data !== undefined && patient.data.verificationStatus !== 'verified';
  const inactive = patient.data !== undefined && patient.data.status !== 'active';
  const walkIn = useAddWalkIn((entry) => {
    toast.success(t('outpatient.queue.walkIn.done', { queueNo: entry.queueNo }));
    onClose();
  });
  const clinic = clinics.find((c) => c.id === clinicId);
  // CL-07, CL-17: no doctors for a clinic that does not accept this patient.
  const eligibility: EligibilityResult =
    clinic && patient.data
      ? checkClinicEligibility(clinic.eligibility, patient.data, hospitalDate())
      : { ok: true };
  const doctorOptions = eligibility.ok
    ? doctors.filter((d) => clinicId !== '' && d.clinicIds.includes(clinicId))
    : [];
  const valid =
    patientId !== null &&
    eligibility.ok &&
    clinicId !== '' &&
    doctorId !== '' &&
    confirmed &&
    !billing.payerNameMissing &&
    !unverified &&
    !inactive;

  return (
    <Dialog open onOpenChange={(open) => !open && !walkIn.isPending && onClose()}>
      <DialogContent title={t('outpatient.queue.walkIn.title')}>
        <form
          className="space-y-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setShowErrors(true);
            if (!valid) return;
            void walkIn.submit({ patientId, clinicId, doctorId, ...billing.body });
          }}
        >
          <PatientPicker
            patientId={patientId}
            onChange={setPatientId}
            labels={{
              label: t('outpatient.patientPicker.label'),
              placeholder: t('outpatient.patientPicker.placeholder'),
              noResults: t('outpatient.patientPicker.noResults'),
              change: t('outpatient.patientPicker.change'),
              notActive: t('outpatient.patientPicker.notActive'),
            }}
          />
          {unverified && patientId ? (
            <InlineAlert
              tone="warning"
              title={t('outpatient.checkIn.unverifiedPatient')}
              action={
                <Button asChild variant="secondary" size="sm">
                  <Link to={`/patients/${patientId}/edit`}>
                    {t('outpatient.checkIn.openProfile')}
                  </Link>
                </Button>
              }
            />
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor={ids.clinic}>{t('outpatient.common.clinic')} *</Label>
              <NativeSelect
                id={ids.clinic}
                className="mt-1"
                required
                aria-invalid={showErrors && clinicId === '' ? true : undefined}
                value={clinicId}
                onChange={(e) => {
                  setClinicId(e.target.value);
                  setDoctorId('');
                }}
              >
                <option value="">{t('outpatient.common.select')}</option>
                {clinics.map((c) => (
                  <option key={c.id} value={c.id}>
                    {localName(c, i18n.language)}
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
                aria-invalid={showErrors && doctorId === '' ? true : undefined}
                value={doctorId}
                onChange={(e) => {
                  setDoctorId(e.target.value);
                }}
              >
                <option value="">{t('outpatient.common.select')}</option>
                {doctorOptions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {doctorName(d, i18n.language)}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>
          <ClinicEligibilityNotice result={eligibility} />
          <VisitBillingFields
            patientId={patientId}
            value={billingValue}
            onChange={setBilling}
            showErrors={showErrors}
          />
          <label className="flex items-start gap-2 text-sm font-semibold">
            <Checkbox
              checked={confirmed}
              disabled={unverified}
              onCheckedChange={(v) => {
                setConfirmed(v === true);
              }}
            />
            {t('outpatient.checkIn.identityConfirm')}
          </label>
          {showErrors && !valid ? (
            <p role="alert" className="text-danger text-sm">
              {!confirmed
                ? t('outpatient.checkIn.identityRequired')
                : t('patients.validation.required')}
            </p>
          ) : null}
          <MutationOutcomeAlert outcome={walkIn.outcome} onVerify={() => void walkIn.verify()} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose} disabled={walkIn.isPending}>
              {t('common.actions.close')}
            </Button>
            <SubmitButton
              ready={valid}
              missing={
                [
                  patientId !== null && !unverified && !inactive,
                  clinicId !== '' && eligibility.ok,
                  doctorId !== '',
                  !billing.payerNameMissing,
                  confirmed,
                ].filter((ok) => !ok).length
              }
              pending={walkIn.isPending}
              pendingLabel={t('common.states.saving')}
              disabled={walkIn.isPending || walkIn.isBlocked}
            >
              {t('outpatient.queue.walkIn.submit')}
            </SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
