import { act, screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { patientAccessRoutes } from '@/features/patient-access/routes';
import { i18n } from '@/lib/i18n/i18n';
import { db } from '@/mocks/db';
import { renderWithApp, signInAs, type MockUsername } from '@/test/render';
import * as api from '../api/clinical.api';
import { ClinicalToday } from '../components/today-section';
import { clinicalRoutes } from '../routes';

/** More Clinical Care workflows (allergies, problems, forms, counts, recovery). Synthetic data only. */
async function renderAt(path: string, username: MockUsername) {
  await signInAs(username);
  return renderWithApp(null, {
    path,
    routes: [{ path: '/', children: [...patientAccessRoutes, ...clinicalRoutes] }],
  });
}
const key = () => crypto.randomUUID();
const stay = () => db.clinical.encounters.find((e) => e.encounterType === 'inpatient')!;
const planned = () => db.clinical.cases.find((c) => c.status === 'planned')!;

/** jsdom has no canvas; a minimal 2D context lets the signature pad run in tests only. */
beforeEach(() => {
  const ctx = {
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
    'data:image/png;base64,iVBORw0KGgo=',
  );
  HTMLCanvasElement.prototype.setPointerCapture = vi.fn();
});
afterEach(() => {
  vi.restoreAllMocks();
});

async function drawSignature(ui: { user: UserEvent }) {
  const pad = screen.getByTestId('signature-pad');
  await ui.user.pointer([
    { keys: '[MouseLeft>]', target: pad, coords: { clientX: 10, clientY: 10 } },
    { target: pad, coords: { clientX: 40, clientY: 30 } },
    { keys: '[/MouseLeft]', target: pad },
  ]);
}

/** Moves the planned case to recovery through the API (as the OR team would). */
async function caseToRecovery() {
  await signInAs('doctor1');
  const c = planned();
  const at = (m: number) =>
    new Date(Date.parse('2026-12-07T06:00:00.000Z') + m * 60_000).toISOString();
  let r = await api.recordMilestone(
    c.id,
    // No signed consent/checklist in the fixtures: entering the OR needs a documented override.
    { milestone: 'inOr', at: at(0), rowVersion: c.rowVersion, overrideReason: 'اختبار' },
    key(),
  );
  r = await api.recordMilestone(
    c.id,
    { milestone: 'anesthesiaStart', at: at(5), rowVersion: r.rowVersion },
    key(),
  );
  r = await api.recordMilestone(
    c.id,
    { milestone: 'incision', at: at(10), rowVersion: r.rowVersion },
    key(),
  );
  r = await api.recordMilestone(
    c.id,
    { milestone: 'closure', at: at(40), rowVersion: r.rowVersion, overrideReason: 'اختبار' },
    key(),
  );
  await api.recordMilestone(
    c.id,
    { milestone: 'outOr', at: at(45), rowVersion: r.rowVersion },
    key(),
  );
  return c.id;
}

describe('allergies and problems', () => {
  it('adds and deactivates an allergy and records a coded problem', async () => {
    const e = stay();
    const ui = await act(() => renderAt(`/clinical/encounters/${e.id}?tab=allergies`, 'doctor1'));
    const allergyForm = await screen.findByTestId('allergy-form');
    await ui.user.click(within(allergyForm).getByRole('button', { name: 'إضافة حساسية' }));
    expect(await within(allergyForm).findAllByText(/مطلوب|required/i)).not.toHaveLength(0);
    await ui.user.type(within(allergyForm).getByLabelText(/^المادة/), 'Latex');
    await ui.user.type(within(allergyForm).getByLabelText(/^رد الفعل/), 'حكة');
    await ui.user.selectOptions(within(allergyForm).getByLabelText(/^الشدة/), 'moderate');
    await ui.user.click(within(allergyForm).getByRole('button', { name: 'إضافة حساسية' }));
    const list = await screen.findByTestId('allergy-list');
    const latex = (await within(list).findByText('Latex')).closest('li')!;
    await ui.user.click(within(latex).getByRole('button', { name: 'إيقاف' }));
    const dialog = await screen.findByRole('dialog');
    await ui.user.type(within(dialog).getByRole('textbox'), 'تبين عدم وجود حساسية');
    await ui.user.click(within(dialog).getByRole('button', { name: 'إيقاف' }));
    await waitFor(() =>
      expect(
        within(screen.getByTestId('allergy-list')).queryByText('Latex'),
      ).not.toBeInTheDocument(),
    );
    await ui.user.click(screen.getAllByRole('checkbox', { name: 'إظهار غير النشط' })[0]!);
    expect(
      await within(screen.getByTestId('allergy-list')).findByText('Latex'),
    ).toBeInTheDocument();

    const problemForm = screen.getByTestId('problem-form');
    await ui.user.click(within(problemForm).getByRole('button', { name: 'إضافة تشخيص' }));
    await ui.user.type(within(problemForm).getByLabelText(/^ابحث في ICD-10/), 'قيصرية');
    await ui.user.click(await within(problemForm).findByRole('button', { name: /O82/ }));
    await ui.user.click(within(problemForm).getByRole('button', { name: 'إضافة تشخيص' }));
    const problems = await screen.findByTestId('problem-list');
    const row = (await within(problems).findByText('O82')).closest('li')!;
    await ui.user.click(within(row).getByRole('button', { name: 'تم الشفاء' }));
    const resolve = await screen.findByRole('dialog');
    await ui.user.type(within(resolve).getByRole('textbox'), 'تمت الولادة');
    await ui.user.click(within(resolve).getByRole('button', { name: 'تم الشفاء' }));
    await waitFor(() =>
      expect(
        db.clinical.problems.some((p) => p.icd10Code === 'O82' && p.status === 'resolved'),
      ).toBe(true),
    );
  });
});

describe('orders and summary', () => {
  it('orders a lab test, cancels it with a reason and shows the summary', async () => {
    const e = stay();
    const ui = await act(() => renderAt(`/clinical/encounters/${e.id}?tab=orders`, 'doctor1'));
    const form = await screen.findByTestId('order-form');
    await ui.user.click(within(form).getByRole('button', { name: 'إرسال الطلب' }));
    expect(await within(form).findAllByText(/مطلوب|required/i)).not.toHaveLength(0);
    await ui.user.selectOptions(within(form).getByLabelText(/^النوع/), 'imaging');
    const test = within(form).getByLabelText(/^الفحص/);
    await ui.user.selectOptions(test, within(test).getAllByRole('option')[1]!);
    await ui.user.selectOptions(within(form).getByLabelText(/^الأولوية/), 'urgent');
    await ui.user.click(within(form).getByRole('button', { name: 'إرسال الطلب' }));
    await waitFor(() => expect(screen.getAllByText('عاجل').length).toBeGreaterThan(1));
    const urgent = screen.getAllByTestId('order-item').find((i) => within(i).queryByText('عاجل'))!;
    await ui.user.click(within(urgent).getByRole('button', { name: 'إلغاء الطلب' }));
    const dialog = await screen.findByRole('dialog');
    await ui.user.type(within(dialog).getByRole('textbox'), 'طُلب بالخطأ');
    await ui.user.click(within(dialog).getByRole('button', { name: 'إلغاء الطلب' }));
    await waitFor(() => expect(screen.getByText(/السبب: طُلب بالخطأ/)).toBeInTheDocument());
    await ui.user.click(screen.getByRole('tab', { name: 'الملخص' }));
    expect(await screen.findByTestId('clinical-summary')).toBeInTheDocument();
  });

  it('lists in-patient stays on the ward page in English', async () => {
    await i18n.changeLanguage('en');
    await act(() => renderAt('/clinical/ward', 'nurse1'));
    const table = await screen.findByTestId('ward-table');
    expect(within(table).getAllByRole('link').length).toBeGreaterThanOrEqual(3);
    expect(within(table).getAllByText('In-patient stay').length).toBeGreaterThan(0);
  });
});

describe('consent and peri-operative forms', () => {
  it('fills, saves and signs the ward pre-operative checklist', async () => {
    const c = planned();
    const ui = await act(() => renderAt(`/clinical/surgery/${c.id}?tab=forms`, 'nurse1'));
    const start = await screen.findByTestId('new-form');
    await within(start).findByRole('option', { name: /تحضير/ });
    await ui.user.selectOptions(within(start).getByRole('combobox'), 'preop_checklist');
    await ui.user.click(within(start).getByRole('button', { name: 'بدء النموذج' }));
    const editor = await screen.findByTestId('form-editor');
    expect(
      within(editor).getByText('النموذج غير مكتمل. أكمل الحقول المطلوبة قبل التوقيع.'),
    ).toBeInTheDocument();
    await ui.user.click(within(editor).getByRole('button', { name: 'إظهار الحقول الناقصة' }));
    for (const name of [
      'identityConfirmed',
      'jewelleryDenturesRemoved',
      'fastingConfirmed',
      'consentSigned',
    ]) {
      await ui.user.click(
        within(within(editor).getByTestId(`field-${name}`)).getAllByRole('radio')[0]!,
      );
    }
    await ui.user.type(within(editor).getByLabelText('ملاحظات'), 'لا يوجد');
    expect(within(editor).getByText('احفظ المسودة قبل التوقيع')).toBeInTheDocument();
    await ui.user.click(within(editor).getByRole('button', { name: 'فحص الحقول' }));
    await ui.user.click(within(editor).getByRole('button', { name: 'حفظ المسودة' }));
    const panel = await screen.findByTestId('sign-panel');
    await ui.user.click(within(panel).getByRole('button', { name: 'توقيع' }));
    expect(await within(panel).findByText('التوقيع مطلوب')).toBeInTheDocument();
    await ui.user.type(within(panel).getByLabelText(/^اسم الموقّع/), 'منى سعيد');
    await drawSignature(ui);
    await ui.user.click(within(panel).getByRole('button', { name: 'توقيع' }));
    expect(await screen.findByTestId('signature')).toHaveTextContent('منى سعيد');
    await waitFor(() =>
      expect(
        db.clinical.forms.some(
          (f) => f.templateCode === 'preop_checklist' && f.status === 'signed',
        ),
      ).toBe(true),
    );
    // Requirement 7: the signed form is archived as a PDF with its signatures and audit record.
    const signedPdf = await screen.findByTestId('signed-pdf');
    await waitFor(() =>
      expect(within(signedPdf).getByTestId('signed-pdf-sha')).toBeInTheDocument(),
    );
    const archived = db.clinical.forms.find(
      (f) => f.templateCode === 'preop_checklist' && f.status === 'signed',
    )!;
    expect(archived.signedDocument).toMatchObject({ mediaType: 'application/pdf' });
    expect(archived.signedDocument!.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(atob(db.clinical.formDocuments[archived.id]!).startsWith('%PDF-')).toBe(true);
    const audit = screen.getByTestId('form-audit');
    for (const action of ['إنشاء', 'حفظ مسودة', 'توقيع', 'أرشفة PDF'])
      expect(audit).toHaveTextContent(action);
    const createUrl = vi.fn(() => 'blob:signed-pdf');
    URL.createObjectURL = createUrl;
    URL.revokeObjectURL = vi.fn();
    await ui.user.click(within(signedPdf).getByTestId('download-signed-pdf'));
    await waitFor(() => expect(createUrl).toHaveBeenCalled());
    const blob = (createUrl.mock.calls[0] as unknown as [Blob])[0];
    expect(new TextDecoder().decode(await blob.arrayBuffer()).startsWith('%PDF-')).toBe(true);
    await ui.user.click(await screen.findByRole('button', { name: 'تعديل بنسخة جديدة' }));
    await waitFor(() =>
      expect(db.clinical.forms.filter((f) => f.templateCode === 'preop_checklist')).toHaveLength(2),
    );
  });

  it('lets a relative sign the surgical consent in place of the patient', async () => {
    const c = planned();
    const ui = await act(() => renderAt(`/clinical/surgery/${c.id}?tab=forms`, 'doctor1'));
    const start = await screen.findByTestId('new-form');
    await within(start).findByRole('option', { name: /الموافقة المستنيرة/ });
    await ui.user.selectOptions(within(start).getByRole('combobox'), 'consent_surgical');
    await ui.user.click(within(start).getByRole('button', { name: 'بدء النموذج' }));
    const editor = await screen.findByTestId('form-editor');
    await ui.user.type(within(editor).getByLabelText(/^الإجراء الجراحي/), 'ولادة قيصرية');
    await ui.user.type(within(editor).getByLabelText(/^اسم الطبيب المعالج/), 'د. هالة');
    await ui.user.click(
      within(within(editor).getByTestId('field-anesthesiaType')).getAllByRole('radio')[1]!,
    );
    for (const name of ['natureExplained', 'risksExplained', 'alternativesExplained']) {
      await ui.user.click(
        within(within(editor).getByTestId(`field-${name}`)).getByRole('checkbox'),
      );
    }
    await ui.user.click(
      within(within(editor).getByTestId('field-additionalProceduresConsent')).getAllByRole(
        'radio',
      )[0]!,
    );
    await ui.user.click(
      within(within(editor).getByTestId('field-capacity')).getAllByRole('radio')[2]!,
    );
    await ui.user.type(within(editor).getByLabelText(/^اسم الموقّع/), 'أحمد علي');
    await ui.user.click(within(editor).getByRole('button', { name: 'حفظ المسودة' }));
    const panel = await screen.findByTestId('sign-panel');
    await ui.user.selectOptions(within(panel).getByLabelText(/^صفة الموقّع/), 'relative');
    await ui.user.type(within(panel).getByLabelText(/^اسم الموقّع/), 'أحمد علي');
    await ui.user.click(within(panel).getByRole('button', { name: 'توقيع' }));
    expect(await within(panel).findAllByText(/مطلوب|required/i)).not.toHaveLength(0);
    await ui.user.type(within(panel).getByLabelText(/^صلة القرابة/), 'الزوج');
    await drawSignature(ui);
    await ui.user.click(within(panel).getByRole('button', { name: 'توقيع' }));
    await waitFor(() => expect(screen.getByTestId('signature')).toHaveTextContent('الزوج'));
    const form = db.clinical.forms.find((f) => f.templateCode === 'consent_surgical')!;
    expect(form.status).toBe('partially_signed');
    // Printed in the layout of the hospital's paper consent (prototype print template).
    await ui.user.click(screen.getByTestId('open-form-print'));
    const sheet = await screen.findByTestId('form-print');
    expect(sheet).toHaveTextContent('نموذج الموافقة المستنيرة للتدخل الجراحي');
    expect(sheet).toHaveTextContent('مركز جايدا للنساء والتوليد والحقن المجهري');
    expect(sheet).toHaveTextContent('ولادة قيصرية');
    expect(sheet).toHaveTextContent('أحمد علي');
    expect(sheet).toHaveTextContent(`HASH: ${form.payloadHash}`);
    expect(within(sheet).getByAltText('توقيع المقر')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'طباعة / تصدير PDF' })).toBeInTheDocument();
  });
});

describe('count sheet and recovery', () => {
  it('reconciles a count and signs it off with a second nurse', async () => {
    const c = planned();
    const ui = await act(() => renderAt(`/clinical/surgery/${c.id}?tab=counts`, 'nurse1'));
    const sheet = await screen.findByTestId('count-sheet');
    await ui.user.type(within(sheet).getByLabelText('الصنف'), 'شاش');
    await ui.user.type(within(sheet).getByLabelText('العدد الأولي'), '10');
    await ui.user.click(within(sheet).getByRole('button', { name: 'إضافة صنف' }));
    const line = await within(sheet).findByTestId('count-line');
    await ui.user.clear(within(line).getByLabelText('المضاف'));
    await ui.user.type(within(line).getByLabelText('المضاف'), '2');
    await ui.user.type(within(line).getByLabelText('عند الإغلاق'), '12');
    await ui.user.type(within(line).getByLabelText('العد النهائي'), '11');
    expect(within(line).getByLabelText('العد النهائي')).toHaveClass('border-red-500');
    await ui.user.click(within(line).getByRole('button', { name: 'حفظ' }));
    const signOff = await screen.findByTestId('count-sign-off');
    expect(await within(signOff).findByText('يوجد اختلاف في العد')).toBeInTheDocument();
    const updated = await within(sheet).findByTestId('count-line');
    await ui.user.clear(within(updated).getByLabelText('العد النهائي'));
    await ui.user.type(within(updated).getByLabelText('العد النهائي'), '12');
    await ui.user.click(within(updated).getByRole('button', { name: 'حفظ' }));
    expect(await within(sheet).findByText('العد مطابق')).toBeInTheDocument();
    await ui.user.selectOptions(
      within(screen.getByTestId('count-sign-off')).getByLabelText(/^المراجع الثاني/),
      'st-nur-2',
    );
    await ui.user.click(
      within(screen.getByTestId('count-sign-off')).getByRole('button', { name: 'توقيع العد' }),
    );
    expect(await screen.findByText('تم توقيع العد')).toBeInTheDocument();
  });

  it('scores recovery with Aldrete, shows the next-assessment reminder and finishes the case', async () => {
    const caseId = await caseToRecovery();
    const ui = await act(() => renderAt(`/clinical/surgery/${caseId}?tab=pacu`, 'nurse1'));
    const form = await screen.findByTestId('pacu-form');
    await ui.user.click(within(form).getByRole('button', { name: 'حفظ التقييم' }));
    expect(await within(form).findByRole('alert')).toBeInTheDocument();
    const selects = within(form).getAllByRole('combobox').slice(0, 5);
    for (const select of selects) await ui.user.selectOptions(select, '2');
    expect(within(form).getByTestId('aldrete-total')).toHaveTextContent('10 / 10');
    await ui.user.type(within(form).getByLabelText(/^النبض/), '88');
    await ui.user.click(within(form).getByRole('button', { name: 'حفظ التقييم' }));
    expect(await screen.findByTestId('pacu-table')).toBeInTheDocument();
    expect(await screen.findByText(/يحقق حد الخروج/)).toBeInTheDocument();
    expect(screen.getByText(/التقييم التالي خلال 15 دقيقة/)).toBeInTheDocument();
    ui.unmount();
    const doctor = await act(() => renderAt(`/clinical/surgery/${caseId}`, 'doctor1'));
    await doctor.user.click(await screen.findByTestId('finish-case'));
    await waitFor(() =>
      expect(db.clinical.cases.find((c) => c.id === caseId)?.status).toBe('done'),
    );
  });

  it('shows the overdue PACU reminder on the OR board, the case page and the home page', async () => {
    const caseId = await caseToRecovery();
    // Out of the OR at 06:20, no assessment yet: at 07:00 the first one is 25 minutes late.
    db.clinical.cases.find((c) => c.id === caseId)!.times.outOrAt = '2026-12-07T06:20:00.000Z';
    const board = await act(() => renderAt('/clinical/or', 'nurse1'));
    const badge = await screen.findByTestId('pacu-due-badge');
    expect(badge).toHaveAttribute('data-overdue', 'true');
    expect(badge).toHaveTextContent('تقييم الإفاقة متأخر 25 دقيقة');
    board.unmount();

    // Case page: one banner outside the PACU tab, and only the panel's alert inside it.
    const page = await act(() => renderAt(`/clinical/surgery/${caseId}`, 'nurse1'));
    expect(await screen.findByTestId('pacu-overdue-banner')).toHaveTextContent('25 دقيقة');
    await page.user.click(screen.getByRole('button', { name: 'تسجيل التقييم' }));
    expect(await screen.findByTestId('pacu-overdue')).toBeInTheDocument();
    expect(screen.queryByTestId('pacu-overdue-banner')).not.toBeInTheDocument();
    page.unmount();

    // Home page: the patient is listed once, with a link to the recovery tab.
    await signInAs('nurse1');
    const home = renderWithApp(<ClinicalToday />);
    const list = await screen.findByTestId('pacu-overdue-list');
    expect(within(list).getAllByTestId('pacu-overdue-item')).toHaveLength(1);
    expect(within(list).getByRole('link')).toHaveAttribute(
      'href',
      `/clinical/surgery/${caseId}?tab=pacu`,
    );

    // Recording the assessment clears the reminder everywhere.
    const record = db.clinical.cases.find((c) => c.id === caseId)!;
    await api.recordPacu(
      caseId,
      {
        assessedAt: '2026-12-07T07:00:00.000Z',
        activity: 2,
        respiration: 2,
        circulation: 2,
        consciousness: 2,
        oxygenSaturation: 2,
      },
      key(),
    );
    expect(record.lastPacuAssessedAt).toBe('2026-12-07T07:00:00.000Z');
    home.unmount();
    renderWithApp(<ClinicalToday />);
    const card = await screen.findByTestId('today-clinical');
    await waitFor(() => expect(card.querySelector('[aria-busy="true"]')).toBeNull());
    expect(screen.queryByTestId('pacu-overdue-list')).not.toBeInTheDocument();
  });

  it('warns before finishing with a low Aldrete score and records the documented override', async () => {
    const caseId = await caseToRecovery();
    await signInAs('nurse1');
    await api.recordPacu(
      caseId,
      {
        assessedAt: '2026-12-07T06:55:00.000Z',
        activity: 1,
        respiration: 1,
        circulation: 1,
        consciousness: 1,
        oxygenSaturation: 1,
      },
      key(),
    );
    const ui = await act(() => renderAt(`/clinical/surgery/${caseId}`, 'doctor1'));
    const check = await screen.findByTestId('safety-check-finish');
    expect(check).toHaveAttribute('data-state', 'incomplete');
    expect(check).toHaveTextContent('آخر درجة ألدريت أقل من حد الخروج');
    await ui.user.click(screen.getByTestId('finish-case'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByTestId('safety-warnings')).toHaveTextContent(
      'آخر درجة ألدريت أقل من حد الخروج',
    );
    expect(db.clinical.cases.find((c) => c.id === caseId)?.status).toBe('in_pacu');
    await ui.user.type(within(dialog).getByRole('textbox'), 'نقل للعناية المركزة بقرار الاستشاري');
    await ui.user.click(within(dialog).getByRole('button', { name: 'متابعة بسبب موثق' }));
    await waitFor(() =>
      expect(db.clinical.cases.find((c) => c.id === caseId)?.status).toBe('done'),
    );
    const overrides = db.clinical.cases.find((c) => c.id === caseId)!.safetyOverrides;
    expect(overrides.map((o) => o.step)).toEqual(['in_or', 'closure', 'finish']);
    expect(overrides.at(-1)).toMatchObject({
      reason: 'نقل للعناية المركزة بقرار الاستشاري',
      warnings: [expect.objectContaining({ code: 'ALDRETE_BELOW_THRESHOLD' })],
    });
    const history = await screen.findByTestId('safety-overrides');
    expect(within(history).getAllByTestId('safety-override')).toHaveLength(3);
    expect(history).toHaveTextContent('نقل للعناية المركزة بقرار الاستشاري');
  });

  it('cancels a planned case with a reason', async () => {
    const c = planned();
    const ui = await act(() => renderAt(`/clinical/surgery/${c.id}`, 'doctor1'));
    await ui.user.click(await screen.findByRole('button', { name: 'إلغاء العملية' }));
    const dialog = await screen.findByRole('dialog');
    await ui.user.type(within(dialog).getByRole('textbox'), 'المريضة لم تصم');
    await ui.user.click(within(dialog).getByRole('button', { name: 'إلغاء العملية' }));
    expect(await screen.findByText('ألغيت: المريضة لم تصم')).toBeInTheDocument();
  });
});
