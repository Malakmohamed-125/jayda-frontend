import { CheckCircle2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Ltr } from '@/components/patient/bidi-text';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatDateTime } from '@/lib/dates/format';
import type { Appointment } from '../types/outpatient.types';
import { clinicName, doctorName, patientName } from '../utils/display';

export function BookingConfirmation({
  appointment,
  onBookAnother,
}: {
  appointment: Appointment;
  onBookAnother: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const day = appointment.startsAt.slice(0, 10);
  return (
    <Card role="status" data-testid="booking-confirmed">
      <CardContent className="space-y-4 p-6">
        <div className="text-success flex items-center gap-2 text-lg font-bold">
          <CheckCircle2 aria-hidden="true" />
          {t('outpatient.book.confirmed')}
        </div>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-slate-500">{t('outpatient.common.patient')}</dt>
            <dd className="font-semibold">
              {patientName(appointment, lang)} · <Ltr>{appointment.patientMrn}</Ltr>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{t('outpatient.common.time')}</dt>
            <dd className="font-semibold">{formatDateTime(appointment.startsAt, lang)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{t('outpatient.common.clinic')}</dt>
            <dd>{clinicName(appointment, lang)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{t('outpatient.common.doctor')}</dt>
            <dd>{doctorName(appointment, lang)}</dd>
          </div>
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button onClick={onBookAnother}>{t('outpatient.book.bookAnother')}</Button>
          <Button asChild variant="secondary">
            <Link to={`/outpatient/appointments?date=${day}&clinicId=${appointment.clinicId}`}>
              {t('outpatient.book.viewDay')}
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
