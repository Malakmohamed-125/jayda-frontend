import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { patientAccessRoutes } from '@/features/patient-access/routes';
import { db } from '@/mocks/db';
import { renderWithApp, signInAs, type MockUsername } from '@/test/render';
import { NewbornPrint } from '../components/delivery-print';
import { clinicalRoutes } from '../routes';

/** Clinical Care workflows against the stateful mock API. Synthetic data only. */
async function renderAt(path: string, username: MockUsername) {
  await signInAs(username);
  return renderWithApp(null, {
    path,
    routes: [{ path: '/', children: [...patientAccessRoutes, ...clinicalRoutes] }],
  });
}

const stay = () => db.clinical.encounters.find((e) => e.encounterType === 'inpatient')!;
const pregnantStay = () =>
  db.clinical.encounters.find((e) =>
    db.clinical.pregnancies.some((p) => p.patientId === e.patientId && p.status === 'active'),
  )!;

describe('encounter workspace', () => {
  it('shows the allergy banner and lets a doctor write and amend a note', async () => {
    const e = stay();
    const ui = await act(() => renderAt(`/clinical/encounters/${e.id}?tab=notes`, 'doctor1'));
    await waitFor(() =>
      expect(screen.getByTestId('allergy-banner')).toHaveTextContent('Penicillin'),
    );
    const form = await screen.findByTestId('new-note-form');
    await ui.user.type(within(form).getByLabelText(/^نص الملاحظة/), 'المريضة مستقرة بعد العملية');
    await ui.user.click(within(form).getByRole('button', { name: 'حفظ الملاحظة' }));
    const item = await screen.findByText('المريضة مستقرة بعد العملية');
    const row = item.closest('li')!;
    await ui.user.click(within(row as HTMLElement).getByRole('button', { name: 'تعديل' }));
    const dialog = await screen.findByRole('dialog');
    const body = within(dialog).getByLabelText(/^نص الملاحظة/);
    await ui.user.clear(body);
    await ui.user.type(body, 'المريضة مستقرة، تبدأ السوائل بالفم');
    await ui.user.type(within(dialog).getByLabelText(/^السبب/), 'تصحيح الخطة');
    await ui.user.click(within(dialog).getByRole('button', { name: 'حفظ التعديل' }));
    await waitFor(() =>
      expect(screen.getByText('المريضة مستقرة، تبدأ السوائل بالفم')).toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(screen.getByText('المريضة مستقرة بعد العملية')).toHaveClass('line-through'),
    );
  });

  it('flags out-of-range vital signs while typing and saves them', async () => {
    const e = stay();
    const ui = await act(() => renderAt(`/clinical/encounters/${e.id}?tab=vitals`, 'nurse1'));
    const form = await screen.findByTestId('vitals-form');
    const pulse = within(form).getByRole('textbox', { name: /النبض/ });
    await ui.user.type(pulse, '130');
    expect(within(form).getByTestId('vital-flag')).toHaveTextContent('مرتفع');
    await ui.user.type(within(form).getByRole('textbox', { name: /الحرارة/ }), '37.2');
    await ui.user.click(within(form).getByRole('button', { name: 'حفظ القياس' }));
    const table = await screen.findByTestId('vitals-table');
    expect(await within(table).findByText('130')).toBeInTheDocument();
    expect(db.clinical.vitals.some((v) => v.encounterId === e.id && v.pulse === 130)).toBe(true);
  });

  it('requires every history question to be answered', async () => {
    const e = stay();
    const ui = await act(() => renderAt(`/clinical/encounters/${e.id}?tab=history`, 'nurse1'));
    await ui.user.click(await screen.findByRole('button', { name: /الاستبيان/ }));
    const form = await screen.findByTestId('history-form');
    await ui.user.type(within(form).getByLabelText(/^اسم من أجاب/), 'سارة محمود');
    await ui.user.click(within(form).getByRole('button', { name: 'حفظ الاستبيان' }));
    expect(await within(form).findByText('أجب بنعم أو لا على كل الأسئلة')).toBeInTheDocument();
    for (const group of within(form).getAllByTestId(/^yesno-/)) {
      await ui.user.click(within(group).getByRole('radio', { name: 'لا' }));
    }
    await ui.user.click(
      within(within(form).getByTestId('yesno-diabetes')).getByRole('radio', { name: 'نعم' }),
    );
    await ui.user.click(within(form).getByRole('button', { name: 'حفظ الاستبيان' }));
    const view = await screen.findByTestId('history-view');
    expect(within(view).getByText('السكر')).toBeInTheDocument();
  });

  it('asks what the patient is allergic to when the allergy answer is yes (requirement 1)', async () => {
    const e = stay();
    const ui = await act(() => renderAt(`/clinical/encounters/${e.id}?tab=history`, 'nurse1'));
    await ui.user.click(await screen.findByRole('button', { name: /الاستبيان/ }));
    const form = await screen.findByTestId('history-form');
    await ui.user.type(within(form).getByLabelText(/^اسم من أجاب/), 'سارة محمود');
    for (const group of within(form).getAllByTestId(/^yesno-/)) {
      await ui.user.click(within(group).getByRole('radio', { name: 'لا' }));
    }
    // Diabetes, high blood pressure, previous surgeries and last oral intake are all asked.
    expect(within(form).getByTestId('yesno-diabetes')).toBeInTheDocument();
    expect(within(form).getByTestId('yesno-hypertension')).toBeInTheDocument();
    expect(within(form).getByLabelText(/^عمليات سابقة/)).toBeInTheDocument();
    expect(within(form).getByLabelText(/^آخر وقت أكل أو شرب/)).toBeInTheDocument();
    await ui.user.click(
      within(within(form).getByTestId('yesno-allergy')).getByRole('radio', { name: 'نعم' }),
    );
    await ui.user.click(within(form).getByRole('button', { name: 'حفظ الاستبيان' }));
    expect(await within(form).findAllByText(/مطلوب/)).not.toHaveLength(0);
    await ui.user.type(within(form).getByTestId('allergy-details'), 'البنسلين (طفح جلدي)');
    await ui.user.click(within(form).getByRole('button', { name: 'حفظ الاستبيان' }));
    const view = await screen.findByTestId('history-view');
    expect(within(view).getByTestId('history-allergy')).toHaveTextContent('البنسلين (طفح جلدي)');
    expect(db.clinical.history.at(-1)?.allergyDetails).toBe('البنسلين (طفح جلدي)');
  });

  it('records a refused dose with its reason and shows the reason on the chart (requirement 3)', async () => {
    const e = stay();
    const ui = await act(() => renderAt(`/clinical/encounters/${e.id}?tab=medications`, 'nurse1'));
    const chips = await screen.findAllByTestId('dose-chip');
    await ui.user.click(chips[0]!);
    const dialog = await screen.findByRole('dialog');
    await ui.user.selectOptions(within(dialog).getByLabelText(/^النتيجة|^نتيجة/), 'refused');
    await ui.user.click(within(dialog).getByRole('button', { name: 'تسجيل' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await ui.user.type(within(dialog).getByLabelText(/^السبب/), 'رفضت الجرعة بسبب الغثيان');
    await ui.user.click(within(dialog).getByRole('button', { name: 'تسجيل' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(db.clinical.administrations.find((a) => a.status === 'refused')?.reason).toBe(
      'رفضت الجرعة بسبب الغثيان',
    );
    expect(await screen.findByTestId('dose-reason')).toHaveTextContent('رفضت الجرعة بسبب الغثيان');
  });

  it('warns about an allergy before a medication order and requires an override reason', async () => {
    const e = stay();
    const ui = await act(() => renderAt(`/clinical/encounters/${e.id}?tab=medications`, 'doctor1'));
    const form = await screen.findByTestId('medication-order-form');
    await within(form).findByRole('option', { name: /أموكسيسيلين/ });
    await ui.user.selectOptions(within(form).getByLabelText(/^الدواء/), 'AMOXCLAV-1G');
    await ui.user.type(within(form).getByLabelText(/^الجرعة/), '1');
    await ui.user.selectOptions(within(form).getByLabelText(/^التكرار/), 'Q8H');
    await ui.user.click(within(form).getByRole('button', { name: 'حفظ الوصفة' }));
    const warning = await within(form).findByTestId('allergy-warning');
    expect(warning).toHaveTextContent('Penicillin');
    await ui.user.click(within(form).getByRole('button', { name: 'حفظ رغم تنبيه الحساسية' }));
    expect(await within(warning).findByText('اكتب السبب (3 أحرف على الأقل)')).toBeInTheDocument();
    await ui.user.type(
      within(warning).getByLabelText(/^سبب التجاوز/),
      'لا يوجد بديل مناسب، تمت مناقشة الاستشاري',
    );
    await ui.user.click(within(form).getByRole('button', { name: 'حفظ رغم تنبيه الحساسية' }));
    await waitFor(() =>
      expect(
        db.clinical.medicationOrders.some(
          (o) => o.itemCode === 'AMOXCLAV-1G' && o.allergyOverrideReason,
        ),
      ).toBe(true),
    );
    expect(await screen.findByText('تم تجاوز تنبيه الحساسية')).toBeInTheDocument();
  });

  it('blocks giving a dose when the scanned barcode does not match', async () => {
    const e = stay();
    const ui = await act(() => renderAt(`/clinical/encounters/${e.id}?tab=medications`, 'nurse1'));
    const chips = await screen.findAllByTestId('dose-chip');
    await ui.user.click(chips[0]!);
    const dialog = await screen.findByRole('dialog');
    const scan = within(dialog).getByTestId('barcode-input');
    await ui.user.type(scan, '0000000000000');
    expect(within(dialog).getByText(/لا يطابق الدواء الموصوف/)).toBeInTheDocument();
    await ui.user.click(within(dialog).getByRole('button', { name: 'تسجيل' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    const before = db.clinical.administrations.filter((a) => a.status === 'given').length;
    await ui.user.clear(scan);
    const orderId = db.clinical.administrations.find((a) => a.status === 'due')!.orderId;
    const order = db.clinical.medicationOrders.find((o) => o.id === orderId)!;
    const barcode =
      { 'CEFAZ-1G': '6221000000011', 'PARA-1G': '6221000000035' }[order.itemCode] ?? '';
    await ui.user.type(scan, barcode);
    await ui.user.click(within(dialog).getByRole('button', { name: 'تسجيل' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(db.clinical.administrations.filter((a) => a.status === 'given').length).toBe(before + 1);
  });

  it('lets the ward nurse complete the discharge checklist after the doctor signs the summary', async () => {
    const e = stay();
    const ui = await act(() => renderAt(`/clinical/encounters/${e.id}?tab=discharge`, 'doctor1'));
    const form = await screen.findByTestId('discharge-summary-form');
    await ui.user.type(within(form).getByLabelText(/^التشخيص/), 'ولادة قيصرية بدون مضاعفات');
    await ui.user.click(within(form).getByRole('button', { name: 'حفظ الملخص' }));
    await ui.user.click(await screen.findByTestId('sign-summary'));
    expect(await screen.findByText(/وقّعه/)).toBeInTheDocument();
    ui.unmount();

    const nurse = await act(() => renderAt(`/clinical/encounters/${e.id}?tab=discharge`, 'nurse1'));
    const complete = await screen.findByTestId('complete-discharge');
    expect(complete).toBeDisabled();
    for (const code of ['meds_reviewed', 'lines_removed', 'education_given', 'follow_up_booked']) {
      const item = await screen.findByTestId(`clearance-${code}`);
      await nurse.user.click(within(item).getByRole('button', { name: 'تم' }));
      await waitFor(() =>
        expect(
          within(screen.getByTestId(`clearance-${code}`)).queryByRole('button'),
        ).not.toBeInTheDocument(),
      );
    }
    await waitFor(() => expect(screen.getByTestId('complete-discharge')).toBeEnabled());
    await nurse.user.click(screen.getByTestId('complete-discharge'));
    expect(await screen.findByText(/تم الخروج السريري/)).toBeInTheDocument();
  });

  it('previews the Robson group while recording a delivery', async () => {
    const e = pregnantStay();
    const ui = await act(() => renderAt(`/clinical/encounters/${e.id}?tab=obstetrics`, 'doctor1'));
    await ui.user.click(await screen.findByRole('button', { name: 'تسجيل الولادة' }));
    const form = await screen.findByTestId('delivery-form');
    await ui.user.clear(within(form).getByLabelText(/^عمر الحمل/));
    await ui.user.type(within(form).getByLabelText(/^عمر الحمل/), '39');
    await ui.user.selectOptions(within(form).getByLabelText(/^بداية الولادة/), 'pre_labor_cs');
    await ui.user.selectOptions(within(form).getByLabelText(/^نوع الولادة/), 'cs_elective');
    expect(within(form).getByTestId('robson-preview')).toHaveTextContent('المجموعة 5');
    const baby = within(form).getByTestId('newborn-fieldset');
    await ui.user.type(within(baby).getByLabelText(/^الوزن/), '3200');
    await ui.user.type(within(baby).getByLabelText(/^أبجار دقيقة 1(?!0)/), '8');
    await ui.user.type(within(baby).getByLabelText(/^أبجار دقيقة 5/), '9');
    await ui.user.type(within(baby).getByLabelText(/^أبجار دقيقة 10/), '10');
    await ui.user.click(within(form).getByRole('button', { name: 'حفظ الولادة' }));
    expect(await screen.findByTestId('delivery')).toHaveTextContent('المجموعة 5');
    // APGAR at 1, 5 and 10 minutes is stored (requirement 6).
    const saved = db.clinical.deliveries.at(-1)!;
    expect(saved.newborns[0]).toMatchObject({ apgar1: 8, apgar5: 9, apgar10: 10 });

    // Printed Robson form and newborn page, in the prototype's paper layout.
    await ui.user.click(screen.getByTestId('print-robson'));
    const robson = await screen.findByTestId('robson-print');
    expect(robson).toHaveTextContent('Robson Classification Reporting Form');
    expect(robson).toHaveTextContent(`Group ${saved.previousCsCount >= 2 ? '5.2' : '5.1'}`);
    expect(within(robson).getAllByText('✔')).toHaveLength(1);
    await ui.user.click(screen.getByRole('button', { name: 'إغلاق' }));
    await ui.user.click(screen.getByTestId('print-newborn'));
    const newborn = await screen.findByTestId('newborn-print');
    expect(newborn).toHaveTextContent('بيانات الطفل (Newborn Record)');
    expect(newborn).toHaveTextContent('1 min: 8 | 5 min: 9 | 10 min: 10');
    expect(newborn).toHaveTextContent('Birth Weight: 3200 g');
    // No footprint captured yet: the boxes stay blank for the ink print.
    expect(within(newborn).getByTestId('footprint-right').tagName).toBe('DIV');
    ui.unmount();

    // Footprint captured: the footprints are drawn as in the prototype's newborn page (10 Dec).
    renderWithApp(
      <NewbornPrint
        delivery={saved}
        newborn={{ ...saved.newborns[0]!, footprintFileName: 'footprint.png' }}
        mother={{ nameAr: 'الأم', mrn: '1' }}
        onClose={() => undefined}
      />,
    );
    const printed = await screen.findByTestId('newborn-print');
    expect(within(printed).getByTestId('footprint-right').tagName.toLowerCase()).toBe('svg');
    expect(within(printed).getByTestId('footprint-left').tagName.toLowerCase()).toBe('svg');
  });

  it('hides write actions from a user who can only read', async () => {
    const e = stay();
    await act(() => renderAt(`/clinical/encounters/${e.id}?tab=notes`, 'admin1'));
    expect(await screen.findAllByTestId('note-item')).not.toHaveLength(0);
    expect(screen.queryByTestId('new-note-form')).not.toBeInTheDocument();
  });
});

describe('results worklist', () => {
  it('lets a doctor acknowledge a critical result', async () => {
    const ui = await act(() => renderAt('/clinical/results', 'doctor1'));
    await ui.user.selectOptions(await screen.findByLabelText('العرض'), 'critical');
    const ack = await screen.findByTestId('acknowledge-critical');
    await ui.user.click(ack);
    expect(await screen.findByText('لا يوجد شيء هنا الآن')).toBeInTheDocument();
    expect(db.clinical.orders.some((o) => o.result?.critical && !o.result.acknowledgedAt)).toBe(
      false,
    );
  });

  it('lets the lab enter a result for a pending request', async () => {
    const ui = await act(() => renderAt('/clinical/results', 'lab1'));
    const list = await screen.findByTestId('order-list');
    await ui.user.click(within(list).getAllByRole('button', { name: 'إدخال النتيجة' })[0]!);
    const dialog = await screen.findByRole('dialog');
    const input = within(dialog).getAllByRole('textbox')[0]!;
    await ui.user.type(input, '12');
    await ui.user.click(within(dialog).getByRole('button', { name: 'حفظ النتيجة' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('operating rooms', () => {
  it('requires a documented reason to close when the count is not reconciled', async () => {
    const planned = db.clinical.cases.find((c) => c.status === 'planned')!;
    const ui = await act(() => renderAt(`/clinical/surgery/${planned.id}`, 'doctor1'));
    await ui.user.click(await screen.findByTestId('milestone-inOr'));
    await ui.user.click(await screen.findByTestId('milestone-incision'));
    await ui.user.click(await screen.findByTestId('milestone-closure'));
    const override = await screen.findByTestId('closure-override');
    await ui.user.click(screen.getByTestId('milestone-closure'));
    expect(await within(override).findByText('اكتب السبب (3 أحرف على الأقل)')).toBeInTheDocument();
    await ui.user.type(
      within(override).getByLabelText(/^سبب التجاوز/),
      'العد اليدوي مطابق والورقة لم تُستكمل',
    );
    await ui.user.click(screen.getByTestId('milestone-closure'));
    expect(await screen.findByText('تم الإغلاق رغم عدم مطابقة العد')).toBeInTheDocument();
    expect(db.clinical.cases.find((c) => c.id === planned.id)?.closureOverrideReason).toMatch(
      /العد اليدوي/,
    );
  });

  it('shows every room and registers a new case', async () => {
    const ui = await act(() => renderAt('/clinical/or', 'doctor1'));
    expect(await screen.findByTestId('or-room-4')).toBeInTheDocument();
    expect(
      await within(screen.getByTestId('or-room-1')).findByTestId('case-card'),
    ).toBeInTheDocument();
    await ui.user.click(screen.getByRole('button', { name: 'تسجيل عملية في غرفة 2' }));
    const form = await screen.findByTestId('new-case-form');
    await ui.user.click(within(form).getByRole('button', { name: 'تسجيل العملية' }));
    expect(await within(form).findByText('يجب اختيار الجراح')).toBeInTheDocument();
  });
});

describe('consumables', () => {
  it('prints the OR consumables sheet in the paper layout', async () => {
    const c = db.clinical.cases[0]!;
    const ui = await act(() => renderAt(`/clinical/surgery/${c.id}`, 'nurse1'));
    await ui.user.click(await screen.findByTestId('print-or-consumables'));
    const sheet = await screen.findByTestId('or-consumables-print');
    expect(sheet).toHaveTextContent(`كشف بالمستهلكات بغرفة العمليات (OR ${String(c.orRoom)})`);
    expect(sheet).toHaveTextContent(c.procedureText);
    expect(sheet).toHaveTextContent('توقيع رئيسة العمليات');
  });

  it('records a kit and reverses one line with a reason', async () => {
    const e = stay();
    const ui = await act(() => renderAt(`/clinical/encounters/${e.id}?tab=usage`, 'nurse1'));
    const entry = await screen.findByTestId('usage-entry');
    await within(entry).findByRole('button', { name: /شاش/ });
    await ui.user.type(within(entry).getByTestId('usage-scan'), '6222000000017{Enter}');
    expect(await within(entry).findByTestId('usage-lines')).toHaveTextContent('شاش');
    await ui.user.click(within(entry).getByRole('button', { name: 'حفظ' }));
    const list = await screen.findByTestId('usage-list');
    await ui.user.click(within(list).getAllByRole('button', { name: 'عكس' })[0]!);
    const dialog = await screen.findByRole('dialog');
    await ui.user.type(within(dialog).getByRole('textbox'), 'سُجّل بالخطأ');
    await ui.user.click(within(dialog).getByRole('button', { name: 'عكس' }));
    expect(
      await within(screen.getByTestId('usage-list')).findByText('قيد عكسي'),
    ).toBeInTheDocument();
  });
});
