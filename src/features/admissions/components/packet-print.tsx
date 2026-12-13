import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PrintDocumentDialog } from '@/components/print/print-document-dialog';
import { Barcode } from '@/components/print/barcode';
import { PrintLogo } from '@/components/print/print-logo';
import { usePatient, useRelatedPersons } from '@/features/patient-access/public';
import type { Schemas } from '@/lib/api/schema';
import { newIdempotencyKey } from '@/lib/api/idempotency';
import { ageInYears, HOSPITAL_TIME_ZONE } from '@/lib/dates/format';
import { recordPacketPrint } from '../api/admissions.api';

/** "YYYY-MM-DD HH:mm" in hospital time, as the paper permit prints it. */
function paperDateTime(iso: string): string {
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: HOSPITAL_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const v = (type: string) => p.find((x) => x.type === type)?.value ?? '';
  return `${v('year')}-${v('month')}-${v('day')} ${v('hour')}:${v('minute')}`;
}

/**
 * Admission permit, door card and wristband. Layout, wording, borders and signature row copied
 * from the remix-jayda-his prototype's print templates (8 Dec), which match the hospital's paper
 * forms (pages 3, 8 and 14). Barcodes are real Code 128 symbols of each document's stored value
 * (13 Dec). Printing records a print request; no rendered copy is stored (no document service).
 */
export function PacketPrint({
  admission,
  onClose,
}: {
  admission: Schemas['Admission'];
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const ar = i18n.getFixedT('ar');
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('');
  const [recordFailed, setRecordFailed] = useState(false);
  const isReprint = admission.packetPrints.length > 0;
  // Each press of Print records a print request (13 Dec). Printing goes ahead even if recording fails.
  const onPrint = async () => {
    try {
      await recordPacketPrint(
        admission.id,
        {
          documents: ['admission_permit', 'door_card', 'wristband'],
          reason: reason.trim() || null,
        },
        newIdempotencyKey(),
      );
      setRecordFailed(false);
      void queryClient.invalidateQueries();
    } catch {
      setRecordFailed(true);
    }
  };
  const patient = usePatient(admission.patientId).data;
  const related = useRelatedPersons(admission.patientId).data ?? [];
  const guarantor = related.find((r) => r.isGuarantor) ?? related[0];
  const companion = admission.companions.find((c) => !c.endedAt) ?? admission.companions[0];
  const room = admission.currentBed?.bedCode ?? '—';
  const code = (kind: Schemas['PacketDocument']['kind'], fallback: string) =>
    admission.packet.find((d) => d.kind === kind)?.barcode ?? fallback;
  const age = patient ? ageInYears(patient.birthDate) : null;
  const contract = admission.payerName ?? admission.contractClientNameAr;
  const guarantorName = guarantor?.fullName ?? companion?.fullNameAr ?? '—';
  const guarantorNid = guarantor?.nationalId ?? companion?.nationalId ?? '—';
  const signerRelation = guarantor
    ? ar(`patients.related.relations.${guarantor.relation}`)
    : 'نفسه';
  const name = admission.patientNameAr;

  return (
    <PrintDocumentDialog
      onClose={onClose}
      testId="packet-print"
      onPrint={onPrint}
      toolbarExtra={
        <div className="space-y-1">
          {isReprint ? (
            <label className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
              {t('admissions.detail.reprintReason')}
              <input
                className="min-h-[32px] flex-1 rounded-md border border-slate-300 px-2"
                value={reason}
                maxLength={300}
                onChange={(e) => setReason(e.target.value)}
                data-testid="reprint-reason"
              />
            </label>
          ) : null}
          <p className="text-[11px] text-slate-500">{t('admissions.detail.printNotStored')}</p>
          {recordFailed ? (
            <p className="text-xs text-red-700" role="alert">
              {t('admissions.detail.printRecordFailed')}
            </p>
          ) : null}
        </div>
      }
    >
      {/* 1. ADMISSION PERMIT (paper form page 3) */}
      <div className="space-y-4">
        <div className="flex items-start justify-between border-b-2 border-slate-800 pb-3">
          <div>
            <div className="text-base font-bold">مستشفى جايدا للنساء والتوليد والحقن المجهري</div>
            <div className="mt-1 text-[11px] text-slate-600">
              تاريخ الدخول: <span className="font-mono">{paperDateTime(admission.admittedAt)}</span>{' '}
              · الغرفة: <span className="font-mono font-bold">{room}</span>
            </div>
          </div>
          <div className="text-center">
            <div className="border-2 border-slate-900 px-6 py-1 text-sm font-bold">
              إذن دخول رقم <span className="mr-2 font-mono">{admission.admissionNo}</span>
            </div>
            <div className="mt-1.5">
              <Barcode
                value={code('admission_permit', `${admission.admissionNo}-P`)}
                moduleWidth={2}
                height={40}
                testId="barcode-admission_permit"
              />
            </div>
          </div>
          <PrintLogo className="h-12 w-12" />
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-2 border border-slate-800 bg-slate-50 p-3">
          <div>
            <span className="font-bold">كود / اسم المريض:</span>{' '}
            <span className="font-mono">{admission.patientMrn}</span> - {name}
          </div>
          <div>
            <span className="font-bold">السن:</span>{' '}
            <span className="font-mono">{age === null ? '—' : `${String(age)}.00`}</span> ·{' '}
            <span className="font-bold">الديانة:</span> {patient?.religion ?? '—'}
          </div>
          <div>
            <span className="font-bold">العنوان:</span> {patient?.address ?? '—'}
          </div>
          <div>
            <span className="font-bold">تليفون / موبايل:</span>{' '}
            <span className="font-mono">{patient?.phone ?? '—'}</span>
          </div>
          <div>
            <span className="font-bold">رقم قومي:</span>{' '}
            <span className="font-mono">{patient?.nationalId ?? '—'}</span>
          </div>
          <div>
            <span className="font-bold">الجنسية:</span> {patient?.nationality ?? '—'}
          </div>
          <div>
            <span className="font-bold">حالة الدخول:</span> {admission.reason}
          </div>
          <div>
            <span className="font-bold">الباكدج / التعاقد:</span> {contract}
          </div>
          <div>
            <span className="font-bold">الطبيب الجراح:</span> {admission.attendingNameAr}
          </div>
          <div>
            {/* Phase 1 admission records no anesthetist: left for handwriting. */}
            <span className="font-bold">طبيب التخدير:</span> {'................'}
          </div>
          <div className="col-span-2 mt-1 border-t border-slate-300 pt-1.5">
            <span className="font-bold">بيانات الضامن:</span> {guarantorName} · رقم قومي:{' '}
            <span className="font-mono">{guarantorNid}</span>
          </div>
        </div>

        <div className="border-t-2 border-slate-800 pt-3">
          <div className="mb-3 text-center text-sm font-bold underline">
            إقرار بالموافقة على دخول المستشفى وتلقي العلاج
          </div>
          <div className="grid grid-cols-2 gap-6">
            <div className="space-y-1.5 text-[11px]">
              <p className="font-bold">أقر أنا الموقع أدناه بصفتي (المريض / الزوج / الضامن):</p>
              <p>
                • أقر بالموافقة على دخول المستشفى والالتزام بالقواعد والتعليمات واللوائح الخاصة بها.
              </p>
              <p>
                • أتعهد بسداد كافة نفقات العلاج ونفقات العملية وما يطرأ عليها طبقاً لأسعار المستشفى
                المعلنة.
              </p>
              <p>• في حالة وجود تعاقد تأمين أتعهد بإحضار الموافقة خلال 48 ساعة أو السداد نقداً.</p>
              <p>• المتعلقات الشخصية مسؤوليتي الشخصية وليست مسؤولية المستشفى.</p>
              <p>
                • مواعيد الزيارة من 10 ص حتى 8 م وتواجد مرافق بعد 8 م يحتسب كمرافق بدون سرير أو
                وجبات.
              </p>
              <p>
                • أتعهد بمغادرة الغرفة بعد تصريح الطبيب المعالج قبل الساعة 11 صباحاً وإلا يحتسب يوم
                إقامة جديد.
              </p>
            </div>
            <div
              dir="ltr"
              lang="en"
              className="space-y-1.5 border-r border-slate-200 pr-4 text-[10px] text-slate-700"
            >
              <p className="font-bold">I: who undersigned</p>
              <p>
                - State my free acceptance for hospital admission and to follow hospital rules and
                regulations.
              </p>
              <p>
                - To pay complete hospital fees according to hospital price list that I revised and
                accepted.
              </p>
              <p>
                - In case of insurance contract, approval should be available within 48 hours or I
                will settle the amount due.
              </p>
              <p>
                - Personal belongings is patient&apos;s responsibility, not the responsibility of
                the hospital.
              </p>
              <p>
                - Visiting hours from 10 a.m : 8 p.m; presence of guest after 8 pm will be
                considered patient companion.
              </p>
            </div>
          </div>
          <div className="mt-6 grid grid-cols-3 gap-4 border-t border-slate-300 pt-3">
            <div>
              <span className="font-bold">توقيع المقر:</span>{' '}
              <span>{guarantor?.fullName ?? name}</span>
            </div>
            <div>
              <span className="font-bold">صلة القرابة:</span> {signerRelation}
            </div>
            <div>
              <span className="font-bold">الرقم القومي:</span>{' '}
              <span className="font-mono">
                {guarantor ? (guarantor.nationalId ?? '—') : (patient?.nationalId ?? '—')}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. DOOR CARD & WRISTBAND (paper form pages 8 and 14) */}
      <div className="print-page-break mt-8 space-y-8">
        <div className="border-2 border-slate-900 p-6" data-testid="door-card">
          <div className="grid grid-cols-3 border border-slate-900">
            <div className="col-span-3 border-b border-slate-900 p-3 text-base font-bold">
              اسم المريض: {name}
            </div>
            <div className="flex items-center justify-center border-l border-slate-900 p-4">
              <span className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-slate-900 font-mono text-lg font-bold">
                {room}
              </span>
            </div>
            <div className="flex items-center justify-center border-l border-slate-900 p-4 text-base font-bold">
              غرفة
            </div>
            <div className="flex flex-col justify-center p-4">
              <span className="text-sm font-bold">تنبيهات التمريض:</span>
              {/* No nursing alerts are recorded on the admission yet: written by hand. */}
              <span className="mt-1 text-xs">................................</span>
            </div>
            <div className="col-span-3 border-t border-slate-900 p-3 text-sm font-bold">
              اسم الطبيب: {admission.attendingNameAr}
            </div>
          </div>
          <div className="mt-8 flex flex-col items-center">
            <PrintLogo className="h-20 w-20" />
            <div className="font-display mt-2 text-2xl font-bold tracking-widest" lang="en">
              JAYDA
            </div>
            <div className="text-xs text-slate-600" lang="en">
              Obstetrics, Gynecology &amp; IVF Center
            </div>
          </div>
          <div className="mt-3 text-center">
            <Barcode
              value={code('door_card', `${admission.admissionNo}-D`)}
              moduleWidth={2}
              height={40}
              testId="barcode-door_card"
            />
          </div>
        </div>

        <div
          className="flex items-center justify-between border-2 border-dashed border-slate-500 bg-slate-50 p-3"
          data-testid="wristband"
        >
          <div className="flex items-center gap-3">
            <PrintLogo className="h-8 w-8" />
            <div>
              <div className="text-sm font-bold">{name}</div>
              <div className="font-mono text-[11px]" dir="ltr">
                MRN: {admission.patientMrn} · ADM: {admission.admissionNo} · ROOM: {room}
                {patient?.bloodGroup ? ` · ${patient.bloodGroup}` : ''}
              </div>
            </div>
          </div>
          <div className="border border-slate-400 bg-white" dir="ltr">
            <Barcode
              value={code('wristband', `${admission.admissionNo}-W`)}
              moduleWidth={2}
              height={34}
              testId="barcode-wristband"
            />
          </div>
        </div>
      </div>
    </PrintDocumentDialog>
  );
}
