import type { Schemas } from '@/lib/api/schema';

/**
 * SIMULATED document service (mock only, 10 Dec). The real system renders the archived PDF of a
 * signed form on the server after `DocumentRenderRequested`; this stand-in does the same from the
 * form data so the screens can show, hash and download a real PDF file.
 *
 * In a browser it draws an A4 page on a canvas (the browser shapes Arabic text) and wraps the
 * JPEG in a minimal PDF. Where no canvas exists (unit tests in jsdom) it writes a text-only PDF.
 */

type Form = Schemas['FormInstance'];
type Template = Schemas['FormTemplate'];

export interface DocumentPatient {
  nameAr: string;
  mrn: string;
  nationalId: string | null;
}

const A4 = { w: 1240, h: 1754 }; // 150 dpi
const PT = { w: 595.28, h: 841.89 };

const enc = new TextEncoder();

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Writes a PDF from numbered objects; object bodies are bytes. */
function writePdf(objects: Uint8Array[]): Uint8Array {
  const parts: Uint8Array[] = [enc.encode('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')];
  const offsets: number[] = [];
  let size = parts[0]!.length;
  objects.forEach((body, i) => {
    offsets.push(size);
    const head = enc.encode(`${String(i + 1)} 0 obj\n`);
    const tail = enc.encode('\nendobj\n');
    parts.push(head, body, tail);
    size += head.length + body.length + tail.length;
  });
  const xref = [
    `xref\n0 ${String(objects.length + 1)}\n0000000000 65535 f \n`,
    ...offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`),
    `trailer\n<< /Size ${String(objects.length + 1)} /Root 1 0 R >>\nstartxref\n${String(size)}\n%%EOF\n`,
  ].join('');
  parts.push(enc.encode(xref));
  return concat(parts);
}

/** One page per JPEG, each scaled to an A4 page. */
export function pdfFromJpegPages(pages: { jpeg: Uint8Array; width: number; height: number }[]) {
  // 1 catalog, 2 pages, then per page: page, content, image.
  const kids = pages.map((_, i) => `${String(3 + i * 3)} 0 R`).join(' ');
  const objects: Uint8Array[] = [
    enc.encode('<< /Type /Catalog /Pages 2 0 R >>'),
    enc.encode(`<< /Type /Pages /Kids [${kids}] /Count ${String(pages.length)} >>`),
  ];
  pages.forEach((p, i) => {
    const page = 3 + i * 3;
    const draw = `q ${PT.w.toFixed(2)} 0 0 ${PT.h.toFixed(2)} 0 0 cm /Im${String(i)} Do Q`;
    objects.push(
      enc.encode(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PT.w.toFixed(2)} ${PT.h.toFixed(2)}] /Resources << /XObject << /Im${String(i)} ${String(page + 2)} 0 R >> >> /Contents ${String(page + 1)} 0 R >>`,
      ),
      enc.encode(`<< /Length ${String(draw.length)} >>\nstream\n${draw}\nendstream`),
      concat([
        enc.encode(
          `<< /Type /XObject /Subtype /Image /Width ${String(p.width)} /Height ${String(p.height)} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${String(p.jpeg.length)} >>\nstream\n`,
        ),
        p.jpeg,
        enc.encode('\nendstream'),
      ]),
    );
  });
  return writePdf(objects);
}

/** Text-only fallback (ASCII), used where no canvas is available. */
export function textPdf(lines: string[]): Uint8Array {
  const safe = (s: string) => s.replace(/[^\x20-\x7E]/g, '?').replace(/([\\()])/g, '\\$1');
  const body = lines
    .map((l, i) => `BT /F1 10 Tf 40 ${String(800 - i * 14)} Td (${safe(l)}) Tj ET`)
    .join('\n');
  return writePdf([
    enc.encode('<< /Type /Catalog /Pages 2 0 R >>'),
    enc.encode('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
    enc.encode(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>`,
    ),
    enc.encode(`<< /Length ${String(body.length)} >>\nstream\n${body}\nendstream`),
    enc.encode('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'),
  ]);
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromBase64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i);
  return out;
}

function fieldText(
  value: unknown,
  def: { options?: { value: string; labelAr: string }[] } | undefined,
) {
  if (value === undefined || value === null || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'نعم' : 'لا';
  const option = def?.options?.find((o) => o.value === value);
  if (option) return option.labelAr;
  if (Array.isArray(value)) return value.map(String).join('، ');
  if (typeof value === 'object') return JSON.stringify(value);
  return typeof value === 'string' ? value : JSON.stringify(value);
}

const ROLE_AR: Record<string, string> = {
  patient: 'المريض',
  relative: 'القريب',
  witness: 'الشاهد',
  doctor: 'الطبيب المعالج',
  nurse: 'التمريض',
  anesthetist: 'طبيب التخدير',
};

const ACTION_AR: Record<Schemas['FormAuditEntry']['action'], string> = {
  created: 'إنشاء',
  draft_saved: 'حفظ مسودة',
  signed: 'توقيع',
  document_archived: 'أرشفة PDF',
  superseded: 'استبدال بتعديل',
};

/** "YYYY-MM-DD HH:mm" in Cairo time, isolated left-to-right inside Arabic lines. */
function paperTime(iso: string): string {
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const v = (type: string) => p.find((x) => x.type === type)?.value ?? '';
  return `\u2066${v('year')}-${v('month')}-${v('day')} ${v('hour')}:${v('minute')}\u2069`;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Lays out the form on A4 canvas pages, in the style of the printed consent sheet. */
async function renderPages(
  form: Form,
  template: Template | undefined,
  patient: DocumentPatient,
): Promise<{ jpeg: Uint8Array; width: number; height: number }[] | null> {
  if (typeof document === 'undefined') return null;
  const pages: HTMLCanvasElement[] = [];
  let ctx: CanvasRenderingContext2D | null = null;
  let y = 0;
  const M = 90;
  const W = A4.w - 2 * M;
  const right = A4.w - M;
  const newPage = () => {
    const canvas = document.createElement('canvas');
    canvas.width = A4.w;
    canvas.height = A4.h;
    let next: CanvasRenderingContext2D | null = null;
    try {
      next = canvas.getContext('2d');
    } catch {
      next = null;
    }
    if (!next) return false;
    next.fillStyle = '#ffffff';
    next.fillRect(0, 0, A4.w, A4.h);
    next.fillStyle = '#0f172a';
    next.strokeStyle = '#0f172a';
    next.direction = 'rtl';
    next.textAlign = 'right';
    pages.push(canvas);
    ctx = next;
    y = M;
    return true;
  };
  if (!newPage()) return null;
  const c = () => ctx as unknown as CanvasRenderingContext2D;
  const font = (px: number, bold = false) => {
    c().font = `${bold ? '700' : '400'} ${String(px)}px 'IBM Plex Sans Arabic', 'Cairo', Tahoma, Arial, sans-serif`;
  };
  const ensure = (h: number) => {
    if (y + h > A4.h - M) newPage();
  };
  const wrap = (text: string, maxWidth: number): string[] => {
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (c().measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = w;
      } else line = test;
    }
    if (line) lines.push(line);
    return lines;
  };

  // Header: hospital name, boxed title, MRN (same structure as the printed consent sheet).
  font(30, true);
  c().textAlign = 'center';
  c().fillText('مركز جايدا للنساء والتوليد والحقن المجهري', A4.w / 2, y + 30);
  font(26, true);
  const title = form.titleAr;
  const tw = c().measureText(title).width + 60;
  c().fillStyle = '#f1f5f9';
  c().fillRect(A4.w / 2 - tw / 2, y + 48, tw, 46);
  c().fillStyle = '#0f172a';
  c().lineWidth = 2;
  c().strokeRect(A4.w / 2 - tw / 2, y + 48, tw, 46);
  c().fillText(title, A4.w / 2, y + 80);
  c().textAlign = 'left';
  c().direction = 'ltr';
  font(20);
  c().fillText(`MRN: ${patient.mrn}`, M, y + 30);
  c().direction = 'rtl';
  c().textAlign = 'right';
  y += 110;
  c().lineWidth = 4;
  c().beginPath();
  c().moveTo(M, y);
  c().lineTo(right, y);
  c().stroke();
  y += 30;

  // Patient box.
  c().lineWidth = 2;
  c().strokeRect(M, y, W, 90);
  font(22);
  c().fillText(`اسم المريض: ${patient.nameAr}`, right - 20, y + 38);
  c().fillText(`الرقم القومي: \u2066${patient.nationalId ?? '—'}\u2069`, right - 20, y + 74);
  c().fillText(`رقم الملف الطبي: \u2066${patient.mrn}\u2069`, M + W / 2 - 20, y + 38);
  y += 120;

  // Fields.
  const ui = (template?.uiSchema ?? {}) as {
    fields?: Record<string, { labelAr?: string; options?: { value: string; labelAr: string }[] }>;
  };
  const fields = ui.fields ?? {};
  const names = Object.keys(fields).length ? Object.keys(fields) : Object.keys(form.payload);
  for (const name of names) {
    const def = fields[name];
    font(22, true);
    const label = `${def?.labelAr ?? name}:`;
    font(22);
    const lines = wrap(fieldText(form.payload[name], def), W - 340);
    ensure(36 * lines.length + 10);
    font(22, true);
    c().fillText(label, right, y + 26);
    font(22);
    lines.forEach((l, i) => c().fillText(l, right - 340, y + 26 + i * 34));
    y += 34 * lines.length + 8;
  }
  y += 16;

  // Signatures.
  ensure(60);
  font(24, true);
  c().fillText('التوقيعات', right, y + 28);
  y += 44;
  const images = await Promise.all(form.signatures.map((s) => loadImage(s.signatureImage)));
  for (const [i, s] of form.signatures.entries()) {
    ensure(170);
    c().lineWidth = 2;
    c().strokeRect(M, y, W, 150);
    font(22, true);
    const relation = s.signerRelation ? ` (${s.signerRelation})` : '';
    c().fillText(
      `${ROLE_AR[s.signerRole] ?? s.signerRole}: ${s.signerName}${relation}`,
      right - 20,
      y + 36,
    );
    font(18);
    c().fillText(`تاريخ وساعة التوقيع: ${paperTime(s.signedAt)}`, right - 20, y + 70);
    c().direction = 'ltr';
    c().textAlign = 'left';
    c().fillText(`HASH: ${s.payloadHash}`, M + 20, y + 132);
    c().direction = 'rtl';
    c().textAlign = 'right';
    const img = images[i];
    if (img) c().drawImage(img, M + 20, y + 12, 300, 100);
    y += 166;
  }

  // Audit record.
  ensure(60);
  font(24, true);
  c().fillText('سجل التدقيق', right, y + 28);
  y += 44;
  font(18);
  for (const a of form.audit ?? []) {
    ensure(30);
    c().fillText(
      `${paperTime(a.at)} · ${ACTION_AR[a.action]} · ${a.byNameAr}${a.detail ? ` · ${a.detail}` : ''}`,
      right,
      y + 22,
    );
    y += 28;
  }
  ensure(40);
  c().direction = 'ltr';
  c().textAlign = 'left';
  font(16);
  c().fillText(
    `Form ${form.id} · ${form.templateCode} v${String(form.templateVersion)} · payload SHA-256 ${form.payloadHash}`,
    M,
    A4.h - M / 2,
  );

  const out: { jpeg: Uint8Array; width: number; height: number }[] = [];
  for (const page of pages) {
    const url = page.toDataURL('image/jpeg', 0.82);
    if (!url.startsWith('data:image/jpeg')) return null;
    out.push({ jpeg: fromBase64(url.split(',')[1] ?? ''), width: A4.w, height: A4.h });
  }
  return out;
}

/** Renders the archived PDF of a signed form. */
export async function renderSignedFormPdf(
  form: Form,
  template: Template | undefined,
  patient: DocumentPatient,
): Promise<Uint8Array> {
  let pages: Awaited<ReturnType<typeof renderPages>> = null;
  try {
    pages = await renderPages(form, template, patient);
  } catch {
    pages = null;
  }
  if (pages?.length) return pdfFromJpegPages(pages);
  return textPdf([
    'Jayda HIS - signed form (SIMULATED document service, text fallback)',
    `Form: ${form.id}  Template: ${form.templateCode} v${String(form.templateVersion)}`,
    `Patient MRN: ${patient.mrn}`,
    `Payload SHA-256: ${form.payloadHash}`,
    ...form.signatures.map(
      (s) => `Signed by ${s.signerRole} at ${s.signedAt}  hash ${s.payloadHash.slice(0, 16)}`,
    ),
    ...(form.audit ?? []).map((a) => `Audit: ${a.at} ${a.action} ${a.byNameEn}`),
  ]);
}
