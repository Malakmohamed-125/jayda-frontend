import { Printer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { Ltr } from '@/components/patient/bidi-text';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import type { Schemas } from '@/lib/api/schema';
import { formatDate, formatDateTime } from '@/lib/dates/format';
import { assignmentText, bi } from '../utils/display';

/**
 * Browser print fallback for the admission packet. The document service (not built) will render
 * the official permit, wristband and door card with real barcodes; here the barcode is text.
 */
function Barcode({ value, label }: { value: string; label: string }) {
  return (
    <p className="mt-2 font-mono text-sm tracking-widest" aria-label={`${label} ${value}`}>
      <Ltr>|||| {value} ||||</Ltr>
    </p>
  );
}

export function PacketPrint({
  admission,
  onClose,
}: {
  admission: Schemas['Admission'];
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const name = bi(admission.patientNameAr, admission.patientNameEn, lang);
  const bed = admission.currentBed ? assignmentText(admission.currentBed, lang) : '—';
  const code = (kind: Schemas['PacketDocument']['kind']) =>
    admission.packet.find((d) => d.kind === kind)?.barcode ?? '';
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={t('admissions.print.title')} className="max-w-3xl">
        <InlineAlert tone="info" title={t('admissions.print.notice')} />
        <div className="mt-3 space-y-4 print:space-y-8" data-testid="packet-print">
          <section className="rounded-lg border border-slate-300 p-4">
            <h3 className="font-bold">{t('admissions.detail.documents.admission_permit')}</h3>
            <dl className="mt-2 grid grid-cols-2 gap-1 text-sm">
              <dt className="text-slate-500">{t('admissions.print.admissionNo')}</dt>
              <dd>
                <Ltr>{admission.admissionNo}</Ltr>
              </dd>
              <dt className="text-slate-500">{t('admissions.columns.patient')}</dt>
              <dd>{name}</dd>
              <dt className="text-slate-500">{t('admissions.print.mrn')}</dt>
              <dd>
                <Ltr>{admission.patientMrn}</Ltr>
              </dd>
              <dt className="text-slate-500">{t('admissions.print.bed')}</dt>
              <dd>{bed}</dd>
              <dt className="text-slate-500">{t('admissions.print.doctor')}</dt>
              <dd>{bi(admission.attendingNameAr, admission.attendingNameEn, lang)}</dd>
              <dt className="text-slate-500">{t('admissions.print.admittedAt')}</dt>
              <dd>{formatDateTime(admission.admittedAt, lang)}</dd>
            </dl>
            <Barcode value={code('admission_permit')} label={t('admissions.print.barcode')} />
          </section>
          <section className="max-w-md rounded-full border-2 border-slate-400 px-6 py-3">
            <h3 className="sr-only">{t('admissions.detail.documents.wristband')}</h3>
            <p className="font-bold">{name}</p>
            <p className="text-sm">
              <Ltr>{admission.patientMrn}</Ltr> · {t('admissions.print.birthDate')}{' '}
              {formatDate(admission.patientBirthDate, lang)}
            </p>
            <Barcode value={code('wristband')} label={t('admissions.print.barcode')} />
          </section>
          <section className="rounded-lg border border-slate-300 p-4 text-center">
            <h3 className="text-xs text-slate-500">{t('admissions.detail.documents.door_card')}</h3>
            <p className="text-2xl font-bold">{bed}</p>
            <p>{name}</p>
            <p className="text-sm">
              {bi(admission.attendingNameAr, admission.attendingNameEn, lang)}
            </p>
            <Barcode value={code('door_card')} label={t('admissions.print.barcode')} />
          </section>
        </div>
        <div className="mt-4 flex justify-end gap-2 print:hidden">
          <Button variant="ghost" onClick={onClose}>
            {t('admissions.print.close')}
          </Button>
          <Button onClick={() => window.print()}>
            <Printer aria-hidden="true" />
            {t('admissions.print.print')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
