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

/**
 * Footprint box of the newborn page, drawn as in the prototype's print template (10 Dec, Malak's
 * request). The drawing shows only when the newborn record says the footprint was captured;
 * otherwise the box stays blank for the ink print. PHASE 2 / BACKEND: the document service must
 * print the baby's own scanned footprint (footprintFileName) here, not this drawing, before
 * clinical use, because the footprint identifies the baby.
 */
function FootprintBox({ side, captured }: { side: 'right' | 'left'; captured: boolean }) {
  if (!captured) return <div className="mx-auto h-40 w-28" data-testid={`footprint-${side}`} />;
  return (
    <svg
      viewBox="0 0 120 180"
      className="mx-auto h-40 w-28 opacity-85"
      data-testid={`footprint-${side}`}
      aria-hidden="true"
    >
      <g
        transform={side === 'left' ? 'scale(-1, 1) translate(-120, 0)' : undefined}
        fill="#1E3A8A"
        fillOpacity="0.72"
      >
        <ellipse cx="42" cy="30" rx="7" ry="10" />
        <ellipse cx="57" cy="27" rx="5.5" ry="8.5" />
        <ellipse cx="70" cy="31" rx="5" ry="7.5" />
        <ellipse cx="81" cy="38" rx="4.5" ry="7" />
        <ellipse cx="90" cy="47" rx="4" ry="6" />
        <path d="M35 55 C35 42, 85 45, 92 62 C97 75, 86 95, 82 115 C78 135, 85 150, 72 162 C60 170, 44 164, 42 146 C40 128, 48 112, 42 94 C36 78, 35 68, 35 55 Z" />
        <path
          d="M44 65 Q64 62 84 68 M46 80 Q65 78 80 84 M50 135 Q62 132 74 138 M48 148 Q62 146 72 152"
          stroke="#EFF6FF"
          strokeWidth="1.2"
          fill="none"
          opacity="0.65"
        />
      </g>
    </svg>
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
  const captured = newborn.footprintFileName !== null;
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
            <FootprintBox side="right" captured={captured} />
          </div>
          <div className="p-4 text-center">
            <div className="mb-3 border-b border-slate-400 pb-1 text-sm font-bold">
              بصمة القدم اليسرى
            </div>
            <FootprintBox side="left" captured={captured} />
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
