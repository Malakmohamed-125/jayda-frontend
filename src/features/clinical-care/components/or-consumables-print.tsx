import { useTranslation } from 'react-i18next';
import { PrintDocumentDialog } from '@/components/print/print-document-dialog';
import type { Schemas } from '@/lib/api/schema';
import { HOSPITAL_TIME_ZONE } from '@/lib/dates/format';
import { useEncounter, useUsage } from '../hooks/use-clinical-queries';

const time = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat('en-GB', {
        timeZone: HOSPITAL_TIME_ZONE,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(new Date(iso))
    : null;

/**
 * OR consumables sheet (paper form page 18), laid out like the remix-jayda-his prototype's print
 * template (8 Dec): case header, consumables table and the three signature lines.
 */
export function OrConsumablesPrint({
  record,
  onClose,
}: {
  record: Schemas['SurgicalCase'];
  onClose: () => void;
}) {
  const { i18n } = useTranslation();
  const ar = i18n.getFixedT('ar');
  const usage = useUsage({ caseId: record.id }).data ?? [];
  const encounter = useEncounter(record.encounterId ?? '').data;
  const member = (...roles: Schemas['CaseRole'][]) =>
    roles.map((r) => record.team.find((m) => m.role === r)?.nameAr).find(Boolean) ?? '—';
  const surgeon = member('surgeon');
  const anesthetist = member('anesthetist');
  const nurse = member('circulating_nurse', 'scrub_nurse');
  const rows = usage.filter((u) => u.status === 'active');
  return (
    <PrintDocumentDialog onClose={onClose} testId="or-consumables-print">
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b-2 border-slate-900 pb-3">
          <div>
            <div className="text-base font-bold">جايدا للنساء والتوليد والحقن المجهري</div>
            <div className="text-sm font-bold">
              كشف بالمستهلكات بغرفة العمليات (OR {record.orRoom})
            </div>
          </div>
          <div
            className="border border-slate-900 bg-slate-100 px-2 py-1 font-mono text-[10px]"
            dir="ltr"
          >
            STEAM INDICATOR: {record.sterilityIndicatorLot ?? 'OK'}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 border border-slate-800 bg-slate-50 p-2.5">
          <div>
            اسم المريض: <strong>{record.patientNameAr}</strong>
          </div>
          <div>
            رقم الغرفة: <strong>{encounter?.location ?? '—'}</strong>
          </div>
          <div>
            نوع التخدير:{' '}
            <strong>
              {record.anesthesiaType
                ? ar(`clinical.surgery.anesthesiaTypes.${record.anesthesiaType}`)
                : '—'}
            </strong>
          </div>
          <div>
            العملية: <strong>{record.procedureText}</strong>
          </div>
          <div>
            توصيف:{' '}
            <strong>
              {record.complexity ? ar(`clinical.surgery.complexities.${record.complexity}`) : '—'}
            </strong>
          </div>
          <div>
            الوقت:{' '}
            <span className="font-mono">
              {time(record.times.inOrAt) ?? '—'} - {time(record.times.outOrAt) ?? 'جاري'}
            </span>
          </div>
          <div>الجراح: {surgeon}</div>
          <div>التخدير: {anesthetist}</div>
          <div>التمريض: {nurse}</div>
        </div>
        <table className="w-full border-collapse border border-slate-900">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-900 px-2 py-1.5 text-right">الصنف / الدواء</th>
              <th className="border border-slate-900 px-2 py-1.5">التصنيف</th>
              <th className="border border-slate-900 px-2 py-1.5">المقاس</th>
              <th className="border border-slate-900 px-2 py-1.5">العدد</th>
              <th className="border border-slate-900 px-2 py-1.5">المسجل</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id}>
                <td className="border border-slate-900 px-2 py-1.5 font-medium">{u.itemNameAr}</td>
                <td className="border border-slate-900 px-2 py-1.5 text-center">
                  {u.context === 'anesthesia' ? 'تخدير وأدوية' : 'مستلزمات عمليات'}
                </td>
                <td className="border border-slate-900 px-2 py-1.5 text-center font-mono">
                  {u.sizeSpec ?? '—'}
                </td>
                <td className="border border-slate-900 px-2 py-1.5 text-center font-mono font-bold">
                  {u.qty}
                </td>
                <td className="border border-slate-900 px-2 py-1.5 text-center">
                  {u.recordedByNameAr}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="grid grid-cols-3 gap-4 pt-6 text-center font-bold">
          <div>توقيع الجراح: {surgeon}</div>
          <div>توقيع طبيب التخدير: {anesthetist}</div>
          <div>توقيع رئيسة العمليات: {nurse}</div>
        </div>
      </div>
    </PrintDocumentDialog>
  );
}
