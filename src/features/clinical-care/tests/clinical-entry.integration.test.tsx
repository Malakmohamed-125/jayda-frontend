import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { patientAccessRoutes } from '@/features/patient-access/routes';
import { i18n } from '@/lib/i18n/i18n';
import { db } from '@/mocks/db';
import { renderWithApp, signInAs, type MockUsername } from '@/test/render';
import { clinicalRoutes } from '../routes';

/** Entry and validation paths: new case, outpatient completion, pregnancy, consumables. */
async function renderAt(path: string, username: MockUsername) {
  await signInAs(username);
  return renderWithApp(null, {
    path,
    routes: [{ path: '/', children: [...patientAccessRoutes, ...clinicalRoutes] }],
  });
}
const stay = () => db.clinical.encounters.find((e) => e.encounterType === 'inpatient')!;

/** A synthetic open outpatient encounter (normally opened from the doctor's queue). */
function outpatientEncounter() {
  const base = stay();
  const encounter = {
    ...base,
    id: 'enc-test-op',
    encounterType: 'outpatient' as const,
    location: 'عيادة النساء',
    queueEntryId: null,
    rowVersion: 1,
  };
  db.clinical.encounters.push(encounter);
  return encounter;
}

describe('surgical case registration', () => {
  it('registers a case with a patient, surgeon and team, then opens it', async () => {
    const patient = db.patients.find(
      (p) => p.status === 'active' && p.verificationStatus === 'verified',
    )!;
    const ui = await act(() => renderAt('/clinical/or', 'doctor1'));
    await ui.user.click(await screen.findByRole('button', { name: 'تسجيل عملية في غرفة 3' }));
    const form = await screen.findByTestId('new-case-form');
    await ui.user.click(within(form).getByRole('button', { name: 'تسجيل العملية' }));
    expect(await within(form).findAllByText(/مطلوب|required/i)).not.toHaveLength(0);
    await ui.user.type(within(form).getByRole('combobox', { name: 'المريض' }), patient.mrn);
    await ui.user.click(await screen.findByRole('option', { name: new RegExp(patient.mrn) }));
    await ui.user.type(within(form).getByLabelText(/^العملية/), 'استئصال الرحم بالمنظار');
    await ui.user.selectOptions(within(form).getByLabelText(/^تصنيف ASA/), '2');
    await ui.user.selectOptions(within(form).getByLabelText(/^درجة العملية/), 'major');
    await ui.user.selectOptions(within(form).getByLabelText(/^نوع التخدير/), 'general');
    const staff = within(form).getAllByRole('combobox', { name: 'الاسم' });
    await within(staff[0]!).findAllByRole('option', { name: /د[./]/ });
    await ui.user.selectOptions(staff[0]!, within(staff[0]!).getAllByRole('option')[1]!);
    await ui.user.click(within(form).getByRole('button', { name: 'إضافة عضو' }));
    await ui.user.click(within(form).getByRole('button', { name: 'إضافة عضو' }));
    const removes = within(form).getAllByRole('button', { name: 'حذف' });
    await ui.user.click(removes.at(-1)!);
    const roles = within(form).getAllByRole('combobox', { name: 'الدور' });
    await ui.user.selectOptions(roles[1]!, 'anesthetist');
    const names = within(form).getAllByRole('combobox', { name: 'الاسم' });
    await ui.user.selectOptions(names[1]!, 'u-ane-1');
    await ui.user.click(within(form).getByRole('button', { name: 'تسجيل العملية' }));
    expect(
      await screen.findByRole('heading', { name: 'استئصال الرحم بالمنظار' }),
    ).toBeInTheDocument();
    const created = db.clinical.cases.find((c) => c.procedureText === 'استئصال الرحم بالمنظار')!;
    expect(created.team.map((m) => m.role)).toEqual(['surgeon', 'anesthetist']);
    expect(created.orRoom).toBe(3);
  });
});

describe('outpatient consultation', () => {
  it('completes an outpatient consultation, which then becomes read-only', async () => {
    const e = outpatientEncounter();
    const ui = await act(() => renderAt(`/clinical/encounters/${e.id}?tab=notes`, 'doctor1'));
    expect(await screen.findByTestId('new-note-form')).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'الخروج' })).not.toBeInTheDocument();
    await ui.user.click(screen.getByTestId('complete-encounter'));
    const dialog = await screen.findByRole('dialog');
    await ui.user.click(within(dialog).getByRole('button', { name: 'إنهاء الكشف' }));
    await waitFor(() => expect(screen.queryByTestId('new-note-form')).not.toBeInTheDocument());
    expect(screen.getByText('مكتمل')).toBeInTheDocument();
  });

  it('marks a note as entered in error with a reason', async () => {
    const e = outpatientEncounter();
    const ui = await act(() => renderAt(`/clinical/encounters/${e.id}?tab=notes`, 'nurse1'));
    const form = await screen.findByTestId('new-note-form');
    await ui.user.click(within(form).getByRole('button', { name: 'حفظ الملاحظة' }));
    expect(await within(form).findAllByText(/مطلوب|required/i)).not.toHaveLength(0);
    await ui.user.type(within(form).getByLabelText(/^نص الملاحظة/), 'قياس الضغط قبل الكشف');
    await ui.user.type(within(form).getByLabelText(/^ملاحظات إضافية/), 'الرحم متماسك');
    await ui.user.click(within(form).getByRole('button', { name: 'حفظ الملاحظة' }));
    const row = (await screen.findByText('قياس الضغط قبل الكشف')).closest('li')!;
    await ui.user.click(within(row).getByRole('button', { name: 'أُدخلت بالخطأ' }));
    const dialog = await screen.findByRole('dialog');
    await ui.user.click(within(dialog).getByRole('button', { name: 'أُدخلت بالخطأ' }));
    expect(await within(dialog).findByText('اكتب السبب (3 أحرف على الأقل)')).toBeInTheDocument();
    await ui.user.type(within(dialog).getByRole('textbox'), 'مريضة أخرى');
    await ui.user.click(within(dialog).getByRole('button', { name: 'أُدخلت بالخطأ' }));
    await waitFor(() =>
      expect(db.clinical.notes.some((n) => n.status === 'entered_in_error')).toBe(true),
    );
    await ui.user.selectOptions(screen.getByLabelText('تصفية الملاحظات'), 'nursing');
    expect(await screen.findByText(/مريضة أخرى/)).toBeInTheDocument();
  });
});

describe('vital sign validation', () => {
  it('rejects an empty entry, a half blood pressure and impossible values', async () => {
    const e = stay();
    const ui = await act(() => renderAt(`/clinical/encounters/${e.id}?tab=vitals`, 'nurse1'));
    const form = await screen.findByTestId('vitals-form');
    await ui.user.click(within(form).getByRole('button', { name: 'حفظ القياس' }));
    expect(await within(form).findByText('أدخل قياساً واحداً على الأقل')).toBeInTheDocument();
    await ui.user.type(within(form).getByRole('textbox', { name: /الضغط الانقباضي/ }), '120');
    await ui.user.type(within(form).getByRole('textbox', { name: /الحرارة/ }), '60');
    await ui.user.selectOptions(within(form).getByLabelText(/^المكان/), 'pacu');
    await ui.user.click(within(form).getByRole('button', { name: 'حفظ القياس' }));
    expect(await within(form).findAllByText(/مطلوب|نطاق|range|required/i)).not.toHaveLength(0);
    expect(db.clinical.vitals.some((v) => v.tempC === 60)).toBe(false);
    await ui.user.selectOptions(screen.getByLabelText('المؤشر'), 'tempC');
  });
});

describe('pregnancy', () => {
  it('records a new pregnancy with an EDD calculated from the LMP', async () => {
    const e = stay();
    const ui = await act(() => renderAt(`/clinical/encounters/${e.id}?tab=obstetrics`, 'doctor1'));
    await ui.user.click(await screen.findByRole('button', { name: 'تسجيل حمل' }));
    const form = await screen.findByTestId('pregnancy-form');
    await ui.user.click(within(form).getByRole('button', { name: 'حفظ الحمل' }));
    expect(await within(form).findAllByText(/مطلوب|required/i)).not.toHaveLength(0);
    await ui.user.type(within(form).getByLabelText(/^أول يوم لآخر دورة/), '01/06/2026');
    expect(within(form).getByLabelText(/^الموعد المتوقع للولادة/)).toHaveValue('08/03/2027');
    await ui.user.type(within(form).getByLabelText(/^عدد مرات الحمل/), '2');
    await ui.user.type(within(form).getByLabelText(/^عدد الولادات/), '2');
    await ui.user.click(within(form).getByRole('button', { name: 'حفظ الحمل' }));
    expect(await within(form).findAllByText(/نطاق|range/i)).not.toHaveLength(0);
    await ui.user.clear(within(form).getByLabelText(/^عدد الولادات/));
    await ui.user.type(within(form).getByLabelText(/^عدد الولادات/), '1');
    await ui.user.click(within(form).getByRole('button', { name: 'حفظ الحمل' }));
    await waitFor(() => expect(screen.queryByTestId('pregnancy-form')).not.toBeInTheDocument());
    expect(screen.getAllByTestId('pregnancy-card')[0]).toHaveTextContent('جارٍ');
  });
});

describe('consumables', () => {
  it('builds a line list from a kit, adjusts quantities and sizes, in English', async () => {
    await i18n.changeLanguage('en');
    const e = stay();
    const ui = await act(() => renderAt(`/clinical/encounters/${e.id}?tab=usage`, 'nurse1'));
    const entry = await screen.findByTestId('usage-entry');
    await within(entry).findByRole('option', { name: 'Caesarean section kit' });
    await ui.user.selectOptions(within(entry).getByLabelText('Kit'), 'KIT-CS');
    const lines = within(entry).getByTestId('usage-lines');
    await ui.user.click(within(lines).getAllByRole('button', { name: 'Increase' })[0]!);
    await ui.user.click(within(lines).getAllByRole('button', { name: 'Decrease' })[1]!);
    await ui.user.selectOptions(
      within(lines).getAllByRole('combobox', { name: 'Size' })[0]!,
      '2-0',
    );
    await ui.user.type(within(entry).getByTestId('usage-scan'), '999{Enter}');
    expect(await within(entry).findByText('Unknown barcode')).toBeInTheDocument();
    await ui.user.selectOptions(within(entry).getByLabelText('Where'), 'or');
    await ui.user.click(within(entry).getByRole('button', { name: /Vicryl/ }));
    await ui.user.click(within(entry).getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(db.clinical.usage.some((u) => u.kitCode === 'KIT-CS' && u.sizeSpec === '2-0')).toBe(
        true,
      ),
    );
    expect(db.clinical.usage.find((u) => u.itemCode === 'GAUZE-10')?.qty).toBe(5);
  });
});
