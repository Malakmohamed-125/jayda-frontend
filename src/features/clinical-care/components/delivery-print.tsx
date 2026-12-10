import { useTranslation } from 'react-i18next';
import { PrintDocumentDialog } from '@/components/print/print-document-dialog';
import type { Schemas } from '@/lib/api/schema';
import { HOSPITAL_TIME_ZONE } from '@/lib/dates/format';
import { robsonPrintGroup } from '../utils/robson-print';

type Delivery = Schemas['Delivery'];
type Mother = { nameAr: string; mrn: string };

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

/** Robson groups as printed on the hospital's reporting form (prototype, 8 Dec). */
const ROBSON_ROWS: { group: string; en: string }[] = [
  {
    group: '1',
    en: 'Nulliparous women with a single cephalic pregnancy ≥ 37 weeks gestation in spontaneous labor',
  },
  { group: '2a', en: 'Nulliparous women, single cephalic ≥ 37 weeks, labour induced' },
  { group: '2b', en: 'Nulliparous women, single cephalic ≥ 37 weeks, pre-labour CS' },
  {
    group: '3',
    en: 'Multiparous without previous CS, single cephalic ≥ 37 weeks in spontaneous labour',
  },
  {
    group: '4a',
    en: 'Multiparous without previous CS, single cephalic ≥ 37 weeks, labour induced',
  },
  { group: '4b', en: 'Multiparous without previous CS, single cephalic ≥ 37 weeks, pre-labour CS' },
  { group: '5.1', en: 'Multiparous with one previous CS, single cephalic ≥ 37 weeks' },
  { group: '5.2', en: 'Multiparous with ≥ 2 previous CSs, single cephalic ≥ 37 weeks' },
  { group: '6', en: 'All nulliparous women with a single breech pregnancy' },
  { group: '7', en: 'All multiparous women with a single breech pregnancy (incl. previous CS)' },
  { group: '8', en: 'All women with multiple pregnancies (incl. previous CS)' },
  { group: '9', en: 'All women with a single pregnancy with transverse or oblique lie' },
  { group: '10', en: 'All women with a single cephalic pregnancy < 37 weeks gestation' },
];

export function RobsonPrint({
  delivery,
  mother,
  onClose,
}: {
  delivery: Delivery;
  mother: Mother;
  onClose: () => void;
}) {
  const selected = robsonPrintGroup(delivery);
  return (
    <PrintDocumentDialog onClose={onClose} testId="robson-print">
      <div className="space-y-4">
        <div className="flex items-start justify-between border-b-2 border-slate-900 pb-3">
          <div className="text-xs font-bold">
            <div>مديرية الشؤون الصحية بالقاهرة</div>
            <div>إدارة العلاج الحر</div>
          </div>
          <div className="text-center text-sm font-bold" lang="en">
            Robson Classification Reporting Form
          </div>
          <div className="font-mono text-xs" dir="ltr">
            MRN: {mother.mrn}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 border border-slate-800 bg-slate-50 p-2">
          <div>
            اسم الحالة: <strong>{mother.nameAr}</strong>
          </div>
          <div>
            تاريخ الولادة: <span className="font-mono">{paperDateTime(delivery.deliveredAt)}</span>
          </div>
          <div>
            المجموعة المحسوبة: <strong className="font-mono text-sm">Group {selected}</strong>
          </div>
        </div>
        <table className="w-full border-collapse border border-slate-900 text-[11px]">
          <thead>
            <tr className="bg-slate-200">
              <th className="w-14 border border-slate-900 px-2 py-1">Group</th>
              <th className="border border-slate-900 px-2 py-1 text-left">Obstetric Population</th>
              <th className="w-16 border border-slate-900 px-2 py-1">Selected</th>
              <th className="border border-slate-900 px-2 py-1">Notes</th>
            </tr>
          </thead>
          <tbody>
            {ROBSON_ROWS.map((row) => {
              const isMatch = row.group === selected;
              return (
                <tr key={row.group} className={isMatch ? 'bg-teal-50 font-bold' : ''}>
                  <td className="border border-slate-900 px-2 py-1 text-center font-mono">
                    {row.group}
                  </td>
                  <td className="border border-slate-900 px-2 py-1 text-left" dir="ltr" lang="en">
                    {row.en}
                  </td>
                  <td className="border border-slate-900 px-2 py-1 text-center text-base">
                    {isMatch ? '✔' : ''}
                  </td>
                  <td className="border border-slate-900 px-2 py-1">
                    {isMatch ? (delivery.indicationNotes ?? '') : ''}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="flex justify-between pt-4 font-bold">
          <div>التشخيص: {delivery.indicationNotes ?? '—'}</div>
          <div>توقيع الطبيب: {delivery.recordedByNameAr}</div>
        </div>
      </div>
    </PrintDocumentDialog>
  );
}

export function NewbornPrint({
  delivery,
  newborn,
  mother,
  onClose,
}: {
  delivery: Delivery;
  newborn: Schemas['Newborn'];
  mother: Mother;
  onClose: () => void;
}) {
  const { i18n } = useTranslation();
  const en = i18n.getFixedT('en');
  const resus = (['tactile', 'ambu', 'intubation'] as const).filter(
    (k) => newborn.resuscitation[k],
  );
  return (
    <PrintDocumentDialog onClose={onClose} testId="newborn-print">
      <div className="space-y-5">
        <div className="flex items-center justify-between border-b-2 border-slate-900 pb-2">
          <div className="border border-slate-900 px-4 py-1 text-base font-bold">
            بيانات الطفل (Newborn Record)
          </div>
          <div className="text-xs">
            الأم: <strong>{mother.nameAr}</strong> ({mother.mrn})
          </div>
        </div>
        <div
          className="grid grid-cols-2 gap-3 border border-slate-800 bg-slate-50 p-4"
          dir="ltr"
          lang="en"
        >
          <div>
            <strong>Gender:</strong> {newborn.sex === 'female' ? 'Female' : 'Male'}
          </div>
          <div>
            <strong>Method of Delivery:</strong> {en(`clinical.obstetrics.modes.${delivery.mode}`)}
          </div>
          <div>
            <strong>APGAR Score:</strong> 1 min: {newborn.apgar1} | 5 min: {newborn.apgar5} | 10
            min: {newborn.apgar10 ?? '—'}
          </div>
          <div>
            <strong>Birth Weight:</strong> {newborn.weightG} g
          </div>
          <div>
            <strong>Resuscitation:</strong>{' '}
            {resus.map((k) => en(`clinical.obstetrics.resus.${k}`)).join(', ') || 'None'}
          </div>
          <div>
            <strong>Congenital Anomalies:</strong> {newborn.anomalies || 'None'}
          </div>
        </div>
        <div className="grid grid-cols-2 border-2 border-slate-900">
          <div className="border-l-2 border-slate-900 p-4 text-center">
            <div className="mb-3 border-b border-slate-400 pb-1 text-sm font-bold">
              بصمة القدم اليمنى
            </div>
            {/* Left blank for the ink footprint: a drawn sample must not stand in for the baby's own print. */}
            <div className="mx-auto h-40 w-28" data-testid="footprint-right" />
          </div>
          <div className="p-4 text-center">
            <div className="mb-3 border-b border-slate-400 pb-1 text-sm font-bold">
              بصمة القدم اليسرى
            </div>
            <div className="mx-auto h-40 w-28" data-testid="footprint-left" />
          </div>
        </div>
        <div className="flex justify-between pt-3 font-bold">
          <div>
            تاريخ وساعة الولادة: <span className="font-mono">{paperDateTime(newborn.bornAt)}</span>
          </div>
          <div>طبيب الأطفال: {newborn.pediatricianNameAr ?? '—'}</div>
        </div>
      </div>
    </PrintDocumentDialog>
  );
}
