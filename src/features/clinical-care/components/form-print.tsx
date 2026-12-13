import { PrintDocumentDialog } from '@/components/print/print-document-dialog';
import { PrintLogo } from '@/components/print/print-logo';
import { usePatient } from '@/features/patient-access/public';
import type { Schemas } from '@/lib/api/schema';
import { HOSPITAL_TIME_ZONE } from '@/lib/dates/format';
import { readUiSchema, scoreTotal, type FieldDef } from '../utils/form-template';

type Form = Schemas['FormInstance'];
type Signature = Schemas['FormSignature'];

const ROLE_AR: Record<Signature['signerRole'], string> = {
  patient: 'المريض',
  relative: 'القريب',
  witness: 'الشاهد من المنشأة',
  doctor: 'الطبيب المعالج',
  nurse: 'التمريض',
  anesthetist: 'طبيب التخدير',
};

function paperDateTime(iso: string | null): string {
  if (!iso) return '—';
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

/** Arabic display of a stored answer, using the template's option labels. */
function answer(def: FieldDef | undefined, value: unknown): string {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value === 'boolean') return value ? 'نعم' : 'لا';
  const option = def?.options?.find((o) => o.value === value);
  if (option) return option.labelAr;
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return JSON.stringify(value);
}

function signatureOf(form: Form, ...roles: Signature['signerRole'][]) {
  return roles.map((r) => form.signatures.find((s) => s.signerRole === r)).find(Boolean);
}

/** Header shared by the consent sheets (paper forms pages 5 and 10). */
function ConsentHeader({ title, mrn }: { title: string; mrn: string }) {
  return (
    <div className="flex items-center justify-between border-b-2 border-slate-900 pb-3">
      <PrintLogo className="h-12 w-12" />
      <div className="text-center">
        <div className="text-base font-bold">مركز جايدا للنساء والتوليد والحقن المجهري</div>
        <div className="mt-1 border border-slate-900 bg-slate-100 px-4 py-1 text-sm font-bold">
          {title}
        </div>
      </div>
      <div className="font-mono text-[11px]" dir="ltr">
        MRN: {mrn}
      </div>
    </div>
  );
}

/**
 * Printed form sheets. The surgical consent and the refusal / leaving-against-advice form follow
 * the remix-jayda-his prototype's print templates (8 Dec) exactly. Other forms had no printed
 * template in the prototype, so they use the same header, borders and signature boxes.
 */
export function FormPrint({
  form,
  template,
  onClose,
}: {
  form: Form;
  template: Schemas['FormTemplate'];
  onClose: () => void;
}) {
  const patient = usePatient(form.patientId).data;
  const ui = readUiSchema(template);
  const p = form.payload;
  const a = (name: string) => answer(ui.fields[name], p[name]);
  const name = patient?.fullNameAr ?? '—';
  const mrn = patient?.mrn ?? '—';
  const doctor = signatureOf(form, 'doctor', 'anesthetist');
  const signer = signatureOf(form, 'patient', 'relative');
  const witness = signatureOf(form, 'witness');
  const department = '................';

  let body;
  if (form.templateCode === 'consent_surgical') {
    body = (
      <div className="space-y-4">
        <ConsentHeader title="نموذج الموافقة المستنيرة للتدخل الجراحي" mrn={mrn} />
        <div className="grid grid-cols-2 gap-2 border border-slate-800 p-3">
          <div>
            اسم المريض: <strong>{name}</strong>
          </div>
          <div>النوع: {patient?.sex === 'female' ? '☑ أنثى  ☐ ذكر' : '☐ أنثى  ☑ ذكر'}</div>
          <div>
            الرقم القومي: <span className="font-mono">{patient?.nationalId ?? '—'}</span>
          </div>
          <div>
            تاريخ الميلاد: <span className="font-mono">{patient?.birthDate ?? '—'}</span>
          </div>
          <div>
            رقم التليفون: <span className="font-mono">{patient?.phone ?? '—'}</span>
          </div>
          <div>القسم: {department}</div>
        </div>
        <div className="space-y-2 border border-slate-800 p-4">
          <p>
            أقر أنا: <strong>{a('signerName') || signer?.signerName || name}</strong> بصفتي (
            {a('capacity') || 'المريض نفسه'}) بأنني قد وافقت على التدخل الجراحي التالي ذكره:
          </p>
          <p className="border border-slate-300 bg-slate-50 p-2 text-sm font-bold">
            {a('procedure') || 'إجراء جراحي'}
          </p>
          <p>
            تحت المخدر: <strong>{a('anesthesiaType') || 'نصفي / كلي'}</strong>
          </p>
          <p>
            علماً بأنه قد قام الطبيب المعالج{' '}
            <strong>{a('surgeonName') || doctor?.signerName || '—'}</strong> بشرح طبيعة الإجراء بلغة
            مفهومة وواضحة والبدائل والمضاعفات المحتملة. كذلك أوافق على أي إجراء طبي تتضح الحاجة إليه
            أثناء سير التدخل الجراحي كنقل الدم / دخول الرعاية إذا اقتضت الضرورة.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-4 border border-slate-800 p-3">
          <div>
            <div className="font-bold">توقيع المقر بما فيه:</div>
            {signer ? (
              <img
                src={signer.signatureImage}
                alt="توقيع المقر"
                className="mt-1 h-12 border border-slate-200"
              />
            ) : (
              <div className="mt-3 border-b border-slate-400" />
            )}
            <div className="mt-1 font-mono text-[10px] break-all" dir="ltr">
              HASH: {form.payloadHash}
            </div>
          </div>
          <div>
            <div className="font-bold">الطبيب المعالج:</div>
            <div className="mt-2">{doctor?.signerName ?? (a('surgeonName') || '—')}</div>
          </div>
          <div>
            <div className="font-bold">تاريخ وساعة التوقيع:</div>
            <div className="mt-2">
              <span className="font-mono">
                {paperDateTime(form.signedAt ?? signer?.signedAt ?? null)}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  } else if (form.templateCode === 'consent_refusal') {
    body = (
      <div className="space-y-4">
        <ConsentHeader
          title="نموذج الموافقة المستنيرة لرفض الإجراء الطبي ومغادرة المنشأة الطبية"
          mrn={mrn}
        />
        <div className="grid grid-cols-2 gap-2 border border-slate-800 p-3">
          <div>
            اسم المريض: <strong>{name}</strong>
          </div>
          <div>
            الرقم القومي: <span className="font-mono">{patient?.nationalId ?? '—'}</span>
          </div>
          <div>
            رقم الملف الطبي: <span className="font-mono">{mrn}</span>
          </div>
          <div>القسم: {department}</div>
        </div>
        <div className="space-y-2 border border-slate-800 p-4">
          <div className="font-bold">
            ☑ {a('refusalType') || 'رفض الإجراء الطبي / مغادرة المنشأة خلافاً لتوصية الطبيب المعالج'}
          </div>
          <p>
            أقر أنا الموقع أدناه <strong>{a('signerName') || signer?.signerName || name}</strong>{' '}
            بأنني أرفض تلقي الإجراء الطبي وهو:{' '}
            <strong>{a('procedureRefused') || 'استكمال الإقامة والعلاج'}</strong>
          </p>
          {a('reasons') ? <p>الأسباب: {a('reasons')}</p> : null}
          <p>
            وقد قام الطبيب المعالج <strong>{doctor?.signerName ?? '—'}</strong> بشرح حالتي الصحية
            والمضاعفات التي قد تنجم عن الرفض، وعرض البدائل الطبية المتاحة، وأقر بأنني أتحمل
            المسؤولية الكاملة دون ضغط أو إكراه.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-4 border border-slate-800 p-3">
          <div>
            <div className="font-bold">المقر بما فيه:</div>
            {signer ? (
              <img
                src={signer.signatureImage}
                alt="توقيع"
                className="mt-1 h-12 border border-slate-200"
              />
            ) : null}
          </div>
          <div>
            <div className="font-bold">الشاهد من المنشأة:</div>
            <div>{witness?.signerName ?? '—'}</div>
          </div>
          <div>
            <div className="font-bold">الطبيب المعالج:</div>
            <div>{doctor?.signerName ?? '—'}</div>
          </div>
        </div>
      </div>
    );
  } else {
    body = (
      <div className="space-y-4">
        <ConsentHeader title={form.titleAr} mrn={mrn} />
        <div className="grid grid-cols-2 gap-2 border border-slate-800 p-3">
          <div>
            اسم المريض: <strong>{name}</strong>
          </div>
          <div>
            الرقم القومي: <span className="font-mono">{patient?.nationalId ?? '—'}</span>
          </div>
          <div>
            رقم الملف الطبي: <span className="font-mono">{mrn}</span>
          </div>
          <div>
            تاريخ الميلاد: <span className="font-mono">{patient?.birthDate ?? '—'}</span>
          </div>
        </div>
        {ui.sections.map((section) => (
          <table key={section.titleEn} className="w-full border-collapse border border-slate-900">
            <thead>
              <tr className="bg-slate-100">
                <th colSpan={2} className="border border-slate-900 px-2 py-1.5 text-right">
                  {section.titleAr}
                </th>
              </tr>
            </thead>
            <tbody>
              {section.fields.map((f) => (
                <tr key={f}>
                  <td className="w-1/2 border border-slate-900 px-2 py-1.5 font-medium">
                    {ui.fields[f]?.labelAr ?? f}
                  </td>
                  <td className="border border-slate-900 px-2 py-1.5">{a(f) || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
        {ui.scores.map((score) => {
          const total = scoreTotal(score, p);
          return (
            <div key={score.id} className="border border-slate-800 bg-slate-50 p-2 font-bold">
              {score.labelAr}:{' '}
              <span className="font-mono" dir="ltr">
                {total === null ? '—' : `${String(total)} / ${String(score.max)}`}
              </span>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <PrintDocumentDialog onClose={onClose} testId="form-print">
      {body}
      {form.templateCode !== 'consent_surgical' && form.templateCode !== 'consent_refusal' ? (
        <div className="mt-4 grid grid-cols-3 gap-4 border border-slate-800 p-3">
          {form.signatures.length === 0 ? (
            <div className="col-span-3 text-center text-slate-500">
              ................................
            </div>
          ) : (
            form.signatures.map((s) => (
              <div key={s.id}>
                <div className="font-bold">{ROLE_AR[s.signerRole]}:</div>
                <div>
                  {s.signerName}
                  {s.signerRelation ? ` (${s.signerRelation})` : ''}
                </div>
                <img
                  src={s.signatureImage}
                  alt={`توقيع ${s.signerName}`}
                  className="mt-1 h-12 border border-slate-200"
                />
                <div className="mt-1 text-[10px]">
                  <span className="font-mono">{paperDateTime(s.signedAt)}</span>
                </div>
              </div>
            ))
          )}
        </div>
      ) : null}
    </PrintDocumentDialog>
  );
}
