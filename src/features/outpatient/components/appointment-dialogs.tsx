import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { ErrorState } from '@/components/feedback/error-state';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { Ltr } from '@/components/patient/bidi-text';
import { Badge } from '@/components/ui/badge';
import { SubmitButton } from '@/components/forms/submit-readiness';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { usePermission } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatDateTime, hospitalDate } from '@/lib/dates/format';
import {
  useCancelAppointment,
  useCheckIn,
  useMarkNoShow,
  useRescheduleAppointment,
} from '../hooks/use-outpatient-mutations';
import { useAppointment } from '../hooks/use-outpatient-queries';
import type { Appointment, CancelReasonCode } from '../types/outpatient.types';
import { APPOINTMENT_TONE, clinicName, doctorName, patientName } from '../utils/display';
import { SlotPicker, type SlotChoice } from './slot-picker';

const CANCEL_REASONS = [
  'patient_request',
  'doctor_unavailable',
  'duplicate_booking',
  'other',
] as const;

interface DialogProps {
  appointment: Appointment;
  onClose: () => void;
}

function Footer({
  pending,
  blocked,
  onClose,
  submitLabel,
  destructive = false,
  disabled = false,
  missing = 0,
}: {
  pending: boolean;
  blocked: boolean;
  onClose: () => void;
  submitLabel: string;
  destructive?: boolean;
  disabled?: boolean;
  /** Fields still needed: the button stays grey until this is 0 (CL-16). */
  missing?: number;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex justify-end gap-2 pt-2">
      <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>
        {t('common.actions.close')}
      </Button>
      <SubmitButton
        ready={missing === 0}
        missing={missing}
        variant={destructive ? 'danger' : 'primary'}
        pending={pending}
        pendingLabel={t('common.states.saving')}
        disabled={pending || blocked || disabled}
      >
        {submitLabel}
      </SubmitButton>
    </div>
  );
}

function PatientLine({ appointment }: { appointment: Appointment }) {
  const { i18n } = useTranslation();
  return (
    <p className="rounded-lg bg-slate-50 p-3 text-sm">
      <span className="font-semibold">{patientName(appointment, i18n.language)}</span> ·{' '}
      <Ltr>{appointment.patientMrn}</Ltr> · {formatDateTime(appointment.startsAt, i18n.language)} ·{' '}
      {doctorName(appointment, i18n.language)}
    </p>
  );
}

export function CheckInDialog({ appointment, onClose }: DialogProps) {
  const { t, i18n } = useTranslation();
  const [confirmed, setConfirmed] = useState(false);
  const [showError, setShowError] = useState(false);
  const checkIn = useCheckIn(appointment, (entry) => {
    toast.success(t('outpatient.checkIn.done', { queueNo: entry.queueNo }));
    onClose();
  });
  const unverified = appointment.patientVerificationStatus !== 'verified';
  return (
    <Dialog open onOpenChange={(open) => !open && !checkIn.isPending && onClose()}>
      <DialogContent
        title={t('outpatient.checkIn.title')}
        description={t('outpatient.checkIn.description')}
      >
        <form
          className="space-y-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!confirmed) {
              setShowError(true);
              return;
            }
            void checkIn.submit(undefined);
          }}
        >
          <div
            className="rounded-lg border border-slate-200 p-3 text-sm"
            data-testid="check-in-identity"
          >
            <p className="text-base font-bold">{patientName(appointment, i18n.language)}</p>
            <p>
              <Ltr>{appointment.patientMrn}</Ltr> · <Ltr>{appointment.patientPhone}</Ltr>
            </p>
            <p className="text-slate-600">
              {clinicName(appointment, i18n.language)} ·{' '}
              {formatDateTime(appointment.startsAt, i18n.language)}
            </p>
          </div>
          {unverified ? (
            <InlineAlert
              tone="warning"
              title={t('outpatient.checkIn.unverifiedPatient')}
              action={
                <Button asChild variant="secondary" size="sm">
                  <Link to={`/patients/${appointment.patientId}/edit`}>
                    {t('outpatient.checkIn.openProfile')}
                  </Link>
                </Button>
              }
            />
          ) : (
            <label className="flex items-start gap-2 text-sm font-semibold">
              <Checkbox
                checked={confirmed}
                aria-invalid={showError && !confirmed ? true : undefined}
                onCheckedChange={(v) => {
                  setConfirmed(v === true);
                  if (v === true) setShowError(false);
                }}
              />
              {t('outpatient.checkIn.identityConfirm')}
            </label>
          )}
          {showError && !confirmed ? (
            <p role="alert" className="text-danger text-sm">
              {t('outpatient.checkIn.identityRequired')}
            </p>
          ) : null}
          <MutationOutcomeAlert outcome={checkIn.outcome} onVerify={() => void checkIn.verify()} />
          <Footer
            pending={checkIn.isPending}
            blocked={checkIn.isBlocked}
            onClose={onClose}
            submitLabel={t('outpatient.checkIn.submit')}
            disabled={unverified}
            missing={confirmed ? 0 : 1}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CancelDialog({ appointment, onClose }: DialogProps) {
  const { t, i18n } = useTranslation();
  const ids = { code: useId(), reason: useId() };
  const [reasonCode, setReasonCode] = useState<CancelReasonCode | ''>('');
  const [reason, setReason] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const cancel = useCancelAppointment(appointment, () => {
    toast.success(t('outpatient.appointments.cancel.done'));
    onClose();
  });
  const reasonValid = reason.trim().length >= 3;
  return (
    <Dialog open onOpenChange={(open) => !open && !cancel.isPending && onClose()}>
      <DialogContent
        title={t('outpatient.appointments.cancel.title')}
        description={t('outpatient.appointments.cancel.description', {
          name: patientName(appointment, i18n.language),
        })}
      >
        <form
          className="space-y-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setShowErrors(true);
            if (reasonCode === '' || !reasonValid) return;
            void cancel.submit({ reasonCode, reason: reason.trim() });
          }}
        >
          <PatientLine appointment={appointment} />
          <div>
            <Label htmlFor={ids.code}>{t('outpatient.appointments.cancel.reasonCode')} *</Label>
            <NativeSelect
              id={ids.code}
              className="mt-1"
              required
              aria-invalid={showErrors && reasonCode === '' ? true : undefined}
              aria-describedby={showErrors && reasonCode === '' ? `${ids.code}-e` : undefined}
              value={reasonCode}
              onChange={(e) => {
                setReasonCode(CANCEL_REASONS.find((r) => r === e.target.value) ?? '');
              }}
            >
              <option value="">{t('outpatient.common.select')}</option>
              {CANCEL_REASONS.map((r) => (
                <option key={r} value={r}>
                  {t(`outpatient.appointments.cancel.reasons.${r}`)}
                </option>
              ))}
            </NativeSelect>
            {showErrors && reasonCode === '' ? (
              <p id={`${ids.code}-e`} className="text-danger mt-1 text-sm">
                {t('patients.validation.required')}
              </p>
            ) : null}
          </div>
          <div>
            <Label htmlFor={ids.reason}>{t('outpatient.appointments.cancel.reason')} *</Label>
            <Textarea
              id={ids.reason}
              className="mt-1"
              rows={2}
              maxLength={250}
              required
              aria-invalid={showErrors && !reasonValid ? true : undefined}
              aria-describedby={showErrors && !reasonValid ? `${ids.reason}-e` : undefined}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
              }}
            />
            {showErrors && !reasonValid ? (
              <p id={`${ids.reason}-e`} className="text-danger mt-1 text-sm">
                {t('patients.validation.too_short')}
              </p>
            ) : null}
          </div>
          <MutationOutcomeAlert outcome={cancel.outcome} onVerify={() => void cancel.verify()} />
          <Footer
            pending={cancel.isPending}
            blocked={cancel.isBlocked}
            onClose={onClose}
            submitLabel={t('outpatient.appointments.cancel.submit')}
            destructive
            missing={(reasonCode === '' ? 1 : 0) + (reasonValid ? 0 : 1)}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function NoShowDialog({ appointment, onClose }: DialogProps) {
  const { t, i18n } = useTranslation();
  const noShow = useMarkNoShow(appointment, () => {
    toast.success(t('outpatient.appointments.noShow.done'));
    onClose();
  });
  return (
    <Dialog open onOpenChange={(open) => !open && !noShow.isPending && onClose()}>
      <DialogContent
        title={t('outpatient.appointments.noShow.title')}
        description={t('outpatient.appointments.noShow.description', {
          name: patientName(appointment, i18n.language),
          time: formatDateTime(appointment.startsAt, i18n.language),
        })}
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void noShow.submit(undefined);
          }}
        >
          <MutationOutcomeAlert outcome={noShow.outcome} onVerify={() => void noShow.verify()} />
          <Footer
            pending={noShow.isPending}
            blocked={noShow.isBlocked}
            onClose={onClose}
            submitLabel={t('outpatient.appointments.noShow.submit')}
            destructive
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RescheduleDialog({ appointment, onClose }: DialogProps) {
  const { t, i18n } = useTranslation();
  const today = hospitalDate();
  const reasonId = useId();
  const canOverbook = usePermission(PERMISSIONS.appointmentOverbook);
  const [from, setFrom] = useState(today);
  const [choice, setChoice] = useState<SlotChoice | null>(null);
  const [reason, setReason] = useState('');
  const reschedule = useRescheduleAppointment(appointment, () => {
    toast.success(t('outpatient.appointments.reschedule.done'));
    onClose();
  });
  return (
    <Dialog open onOpenChange={(open) => !open && !reschedule.isPending && onClose()}>
      <DialogContent
        className="max-w-4xl"
        title={t('outpatient.appointments.reschedule.title')}
        description={t('outpatient.appointments.reschedule.description', {
          name: patientName(appointment, i18n.language),
          time: formatDateTime(appointment.startsAt, i18n.language),
        })}
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!choice) return;
            void reschedule
              .submit({
                newSlotId: choice.slot.id,
                overbook: choice.overbook,
                reason: reason.trim() || null,
              })
              .then((result) => {
                if (result.status === 'rejected' && result.error.code === 'SLOT_UNAVAILABLE')
                  setChoice(null);
              });
          }}
        >
          <SlotPicker
            clinicId={appointment.clinicId}
            doctorId={appointment.doctorId}
            from={from}
            onFromChange={setFrom}
            minDate={today}
            selectedId={choice?.slot.id ?? null}
            onSelect={setChoice}
            canOverbook={canOverbook}
            excludeSlotId={appointment.slotId}
          />
          <div>
            <Label htmlFor={reasonId}>{t('outpatient.appointments.reschedule.reason')}</Label>
            <Textarea
              id={reasonId}
              className="mt-1"
              rows={2}
              maxLength={250}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
              }}
            />
          </div>
          <MutationOutcomeAlert
            outcome={reschedule.outcome}
            onVerify={() => void reschedule.verify()}
          />
          <Footer
            pending={reschedule.isPending}
            blocked={reschedule.isBlocked}
            onClose={onClose}
            submitLabel={t('outpatient.appointments.reschedule.submit')}
            missing={choice === null ? 1 : 0}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AppointmentDetailsDialog({
  appointmentId,
  onClose,
}: {
  appointmentId: string;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const query = useAppointment(appointmentId);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent title={t('outpatient.appointments.details.title')}>
        {query.isPending ? (
          <Skeleton className="h-32" />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <div className="space-y-3 text-sm">
            <PatientLine appointment={query.data} />
            <p>
              <Badge tone={APPOINTMENT_TONE[query.data.status]}>
                {t(`common.appointmentStatus.${query.data.status}`)}
              </Badge>{' '}
              {t('outpatient.appointments.details.bookedBy', { name: query.data.bookedByName })}
            </p>
            {query.data.cancelReason ? <p>{query.data.cancelReason}</p> : null}
            <h3 className="font-semibold">{t('outpatient.appointments.details.history')}</h3>
            <ol className="space-y-1 border-s border-slate-200 ps-3">
              {query.data.events.map((event, index) => (
                <li key={`${event.at}-${String(index)}`}>
                  <span className="font-semibold">
                    {t(`outpatient.appointments.details.events.${event.event}`)}
                  </span>{' '}
                  · {formatDateTime(event.at, i18n.language)} · {event.byName}
                  {event.details ? (
                    <span className="text-slate-600"> · {event.details}</span>
                  ) : null}
                </li>
              ))}
            </ol>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
