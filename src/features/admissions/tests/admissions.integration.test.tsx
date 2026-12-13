import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { clinicalRoutes } from '@/features/clinical-care/routes';
import { patientAccessRoutes } from '@/features/patient-access/routes';
import { apiClient } from '@/lib/api/api-client';
import { db } from '@/mocks/db';
import { onClinicalClearance } from '@/mocks/handlers/admissions';
import { renderWithApp, signInAs, type MockUsername } from '@/test/render';
import { admissionRoutes } from '../routes';

/** Scenario B on the screens: admit, move bed, clear clinically and financially, exit. */
async function renderAt(path: string, username: MockUsername) {
  await signInAs(username);
  return renderWithApp(null, {
    path,
    routes: [
      { path: '/', children: [...patientAccessRoutes, ...admissionRoutes, ...clinicalRoutes] },
    ],
  });
}

const freePatient = (sex: 'male' | 'female') =>
  db.patients.find(
    (p) =>
      p.status === 'active' &&
      p.sex === sex &&
      p.birthDate < '2000-01-01' &&
      !db.atd.admissions.some((a) => a.patientId === p.id),
  )!;

function clinicallyClear(encounterId: string) {
  const encounter = db.clinical.encounters.find((e) => e.id === encounterId)!;
  const at = '2026-12-07T06:30:00.000Z';
  db.clinical.discharge[encounterId] = { summary: null, done: {}, clinicallyClearedAt: at };
  encounter.clinicallyDischargedAt = at;
  onClinicalClearance(encounter, { nameAr: 'د. اختبار', nameEn: 'Dr. Test' }, at);
}

describe('admission', () => {
  it('validates, admits into a vacant bed and creates the inpatient encounter', async () => {
    const patient = freePatient('male');
    const ui = await act(() => renderAt(`/admissions/new?patientId=${patient.id}`, 'admission1'));
    const form = await screen.findByTestId('admission-form');
    await ui.user.click(within(form).getByTestId('submit-admission'));
    expect(await within(form).findAllByText(/مطلوب/)).not.toHaveLength(0);
    expect(db.atd.admissions.some((a) => a.patientId === patient.id)).toBe(false);

    await ui.user.selectOptions(within(form).getByLabelText(/^الطبيب المعالج/), 'doc-1');
    await ui.user.type(within(form).getByLabelText(/^سبب الدخول/), 'ملاحظة بعد سقوط');
    await ui.user.click(within(form).getByRole('button', { name: 'إضافة مرافق' }));
    const row = within(form).getByTestId('companion-row');
    await ui.user.type(within(row).getByLabelText(/^اسم المرافق/), 'أحمد سمير');
    await ui.user.type(within(row).getByLabelText(/^الهاتف/), '01012345678');
    await ui.user.type(within(row).getByLabelText(/^صلة القرابة/), 'ابن');
    const picker = within(form).getByTestId('bed-picker');
    await ui.user.click(within(picker).getByRole('radio', { name: /عنبر 203 · 203-A/ }));
    await ui.user.click(within(form).getByTestId('submit-admission'));

    expect(await screen.findByTestId('admission-status')).toHaveTextContent('مقيم');
    const admission = db.atd.admissions.find((a) => a.patientId === patient.id)!;
    expect(admission.currentBed?.bedCode).toBe('203-A');
    expect(admission.companions).toHaveLength(1);
    expect(db.atd.beds.find((b) => b.code === '203-A')?.status).toBe('occupied');
    const encounter = db.clinical.encounters.find((e) => e.id === admission.encounterId)!;
    expect(encounter.location).toBe('عنبر 203 - سرير 203-A');
    expect(db.visits.find((v) => v.id === admission.visitId)?.visitType).toBe('inpatient');
    expect(db.atd.events.map((e) => e.type)).toEqual(
      expect.arrayContaining(['PatientAdmitted', 'AdmissionPacketRequested']),
    );
  });

  it('links an admission to an active IVF cycle of the patient (requirement 3.4)', async () => {
    const patient = freePatient('female');
    db.ivfCycles.push({ id: 'IVF-A-1', patientId: patient.id, label: 'Cycle A', status: 'active' });
    const ui = await act(() => renderAt(`/admissions/new?patientId=${patient.id}`, 'admission1'));
    const form = await screen.findByTestId('admission-form');
    const doctor = within(form).getByLabelText(/^الطبيب المعالج/);
    await waitFor(() => expect(doctor.querySelector('option[value="doc-1"]')).not.toBeNull());
    await ui.user.selectOptions(doctor, 'doc-1');
    await ui.user.type(within(form).getByLabelText(/^سبب الدخول/), 'سحب بويضات');
    const episode = await within(form).findByTestId('episode-link');
    await within(episode).findByRole('option', { name: 'دورة حقن مجهري · Cycle A' });
    await ui.user.selectOptions(episode, 'ivf_cycle:IVF-A-1');
    await ui.user.click(within(within(form).getByTestId('bed-picker')).getAllByRole('radio')[0]!);
    await ui.user.click(within(form).getByTestId('submit-admission'));
    expect(await screen.findByTestId('admission-episode')).toHaveTextContent('Cycle A');
    const admission = db.atd.admissions.find((a) => a.patientId === patient.id)!;
    expect(admission.episode).toMatchObject({ type: 'ivf_cycle', id: 'IVF-A-1' });
    expect(db.visits.find((v) => v.id === admission.visitId)?.episode).toMatchObject({
      type: 'ivf_cycle',
      id: 'IVF-A-1',
    });
  });

  it('asks for the company name when an insurance or contract company pays', async () => {
    const patient = freePatient('female');
    const ui = await act(() => renderAt(`/admissions/new?patientId=${patient.id}`, 'admission1'));
    const form = await screen.findByTestId('admission-form');
    const client = within(form).getByLabelText(/^جهة التعاقد/);
    const options = await within(client).findAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual([
      'نقدي (على حساب المريض)',
      'شركة تأمين',
      'شركة تعاقد',
    ]);
    // Self-pay needs no name.
    expect(within(form).queryByLabelText(/^اسم الشركة/)).toBeNull();
    await ui.user.selectOptions(client, 'cc-ins-a');
    await ui.user.selectOptions(within(form).getByLabelText(/^الطبيب المعالج/), 'doc-1');
    await ui.user.type(within(form).getByLabelText(/^سبب الدخول/), 'متابعة حمل');
    const picker = within(form).getByTestId('bed-picker');
    await ui.user.click(within(picker).getByRole('radio', { name: /عنبر 203 · 203-A/ }));
    await ui.user.click(within(form).getByTestId('submit-admission'));
    const name = within(form).getByLabelText(/^اسم الشركة/);
    await waitFor(() => expect(name).toHaveAccessibleDescription(/مطلوب/));
    expect(db.atd.admissions.some((a) => a.patientId === patient.id)).toBe(false);

    await ui.user.type(name, 'مصر للتأمين');
    await ui.user.click(within(form).getByTestId('submit-admission'));
    expect(await screen.findByTestId('admission-status')).toHaveTextContent('مقيم');
    expect(screen.getByText(/شركة تأمين · مصر للتأمين/)).toBeInTheDocument();
    expect(db.atd.admissions.find((a) => a.patientId === patient.id)).toMatchObject({
      contractClientId: 'cc-ins-a',
      payerName: 'مصر للتأمين',
    });
  });

  it('moves the patient to another bed without rewriting the bed history', async () => {
    const admission = db.atd.admissions[0]!;
    const ui = await act(() => renderAt(`/admissions/${admission.id}`, 'admission1'));
    await ui.user.click(await screen.findByTestId('open-transfer'));
    const dialog = await screen.findByRole('dialog');
    await ui.user.click(within(dialog).getByTestId('confirm-transfer'));
    expect(await within(dialog).findAllByText(/مطلوب/)).not.toHaveLength(0);
    await ui.user.click(within(dialog).getByRole('radio', { name: /جناح 302/ }));
    await ui.user.type(within(dialog).getByLabelText(/^سبب النقل/), 'طلب جناح');
    // The person who asked for the move is required (13 Dec): it may not be the signed-in user.
    expect(within(dialog).getByTestId('transfer-requested-by')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await ui.user.type(within(dialog).getByTestId('transfer-requested-by'), 'د/ هبة النجار');
    await ui.user.click(within(dialog).getByTestId('confirm-transfer'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const rows = within(await screen.findByTestId('bed-history')).getAllByRole('row');
    expect(rows).toHaveLength(3);
    expect(within(rows[2]!).getByTestId('requested-by')).toHaveTextContent('بطلب من د/ هبة النجار');
    expect(admission.bedAssignments.at(-1)?.requestedByName).toBe('د/ هبة النجار');
    expect(admission.bedAssignments[0]?.endedAt).not.toBeNull();
    expect(db.atd.beds.find((b) => b.code === '201')?.status).toBe('cleaning');
    expect(db.clinical.encounters.find((e) => e.id === admission.encounterId)?.location).toBe(
      'جناح 302',
    );
  });

  it('needs both clearances for a routine exit, then frees the bed for cleaning', async () => {
    const admission = db.atd.admissions[1]!;
    clinicallyClear(admission.encounterId!);
    expect(admission.status).toBe('discharge_pending');
    expect(db.atd.beds.find((b) => b.id === admission.currentBed?.bedId)?.status).toBe(
      'awaiting_exit',
    );

    let ui = await act(() => renderAt(`/admissions/${admission.id}`, 'admission1'));
    await ui.user.click(await screen.findByTestId('open-exit'));
    let dialog = await screen.findByRole('dialog');
    await ui.user.selectOptions(within(dialog).getByLabelText(/^نوع الخروج/), 'routine');
    expect(
      within(dialog).getByText('الخروج العادي يحتاج الإخلاء الطبي والمالي.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByTestId('confirm-exit')).toBeDisabled();
    ui.unmount();

    ui = await act(() => renderAt(`/admissions/${admission.id}`, 'billing1'));
    expect(screen.queryByTestId('open-exit')).not.toBeInTheDocument();
    await ui.user.click(await screen.findByTestId('simulate-financial'));
    await waitFor(() =>
      expect(screen.getByTestId('financial-clearance')).toHaveTextContent('محاكاة'),
    );
    // The simulation is labelled as such, keeps its own timestamp and the clinical clearance.
    expect(screen.getByTestId('clearance-simulated')).toHaveTextContent('نظام الحسابات غير مبني');
    const saved = db.atd.admissions.find((a) => a.id === admission.id)!;
    expect(saved.financialClearance).toMatchObject({ simulated: true, source: 'simulation' });
    expect(saved.clinicalClearance?.source).toBe('clinical_service');
    expect(db.atd.events.find((e) => e.type === 'AccountCleared')?.payload).toMatchObject({
      admissionId: admission.id,
      clearedAt: saved.financialClearance!.at,
      simulated: true,
    });
    ui.unmount();

    ui = await act(() => renderAt(`/admissions/${admission.id}`, 'admission1'));
    await ui.user.click(await screen.findByTestId('open-exit'));
    dialog = await screen.findByRole('dialog');
    expect(screen.getByTestId('actual-discharge')).toHaveTextContent('لم يخرج بعد');
    await ui.user.selectOptions(within(dialog).getByTestId('exit-condition'), 'improved');
    await ui.user.click(within(dialog).getByTestId('confirm-exit'));
    await waitFor(() => expect(screen.getByTestId('admission-status')).toHaveTextContent('خرج'));
    expect(admission.dischargeType).toBe('routine');
    // Actual discharge date is separate from the expected date, and the condition is shown.
    expect(admission.dischargedAt).not.toBeNull();
    expect(admission.expectedDischargeDate).toBeTruthy();
    expect(admission.dischargeCondition).toBe('improved');
    expect(screen.getByTestId('actual-discharge')).not.toHaveTextContent('لم يخرج بعد');
    expect(screen.getByTestId('discharge-condition')).toHaveTextContent('تحسن');
    expect(db.atd.beds.find((b) => b.code === '204')?.status).toBe('cleaning');
    expect(db.clinical.encounters.find((e) => e.id === admission.encounterId)?.status).toBe(
      'completed',
    );
    expect(db.visits.find((v) => v.id === admission.visitId)?.status).toBe('closed');
  });

  it('records leaving against medical advice only with a reason', async () => {
    const admission = db.atd.admissions[2]!;
    const ui = await act(() => renderAt(`/admissions/${admission.id}`, 'admission1'));
    await ui.user.click(await screen.findByTestId('open-exit'));
    const dialog = await screen.findByRole('dialog');
    await ui.user.click(within(dialog).getByTestId('confirm-exit'));
    expect(await within(dialog).findAllByText(/مطلوب/)).not.toHaveLength(0);
    await ui.user.type(within(dialog).getByLabelText(/^السبب/), 'رفضت الأسرة استكمال العلاج');
    await ui.user.click(within(dialog).getByTestId('confirm-exit'));
    await waitFor(() => expect(admission.status).toBe('discharged'));
    expect(admission.dischargeType).toBe('against_medical_advice');
    expect(admission.clinicalClearance).toBeNull();
    expect(admission.dischargeCondition).toBe('against_advice');
  });
});

describe('bed board', () => {
  it('shows every status and lets housekeeping mark a cleaned bed vacant', async () => {
    const ui = await act(() => renderAt('/admissions/beds', 'nurse1'));
    const tile = await screen.findByTestId('bed-202');
    expect(tile).toHaveTextContent('تنظيف');
    expect(screen.getByTestId('bed-201')).toHaveTextContent('مشغول');
    expect(screen.getByTestId('bed-402')).toHaveTextContent('خارج الخدمة');
    await ui.user.click(within(tile).getByTestId('bed-202-vacant'));
    await ui.user.click(
      within(await screen.findByRole('dialog')).getByTestId('confirm-bed-status'),
    );
    await waitFor(() => expect(screen.getByTestId('bed-202')).toHaveTextContent('شاغر'));
    expect(screen.getByTestId('bed-summary')).toHaveTextContent('شاغر من');
  });

  it('filters by status and admits a patient straight into a vacant bed', async () => {
    const ui = await act(() => renderAt('/admissions/beds', 'admission1'));
    await screen.findByTestId('bed-202');
    await ui.user.click(screen.getByTestId('bed-filter-vacant'));
    expect(screen.getByTestId('bed-filter-vacant')).toHaveAttribute('aria-pressed', 'true');
    const tiles = [...document.querySelectorAll('li[data-testid^="bed-"]')];
    expect(tiles.length).toBe(db.atd.beds.filter((b) => b.status === 'vacant').length);
    tiles.forEach((tile) => expect(tile).toHaveTextContent('شاغر'));
    expect(screen.queryByTestId('bed-201')).not.toBeInTheDocument();
    await ui.user.click(screen.getByTestId('bed-filter-cleaning'));
    expect(screen.getByTestId('bed-202')).toBeInTheDocument();
    expect(screen.queryByTestId('bed-203-A')).not.toBeInTheDocument();
    await ui.user.click(screen.getByTestId('bed-filter-all'));
    expect(screen.getByTestId('bed-201')).toBeInTheDocument();
    // Only vacant beds offer Admit, and it opens the admission form with that bed chosen.
    expect(within(screen.getByTestId('bed-201')).queryByTestId('bed-201-admit')).toBeNull();
    await ui.user.click(screen.getByTestId('bed-203-A-admit'));
    await waitFor(() => expect(ui.router.state.location.search).toBe('?bedId=bed-203-A'));
    const picker = await screen.findByTestId('bed-picker');
    expect(await within(picker).findByRole('radio', { checked: true })).toHaveAccessibleName(
      /203-A/,
    );
  });

  it('hides housekeeping actions from users without the permission', async () => {
    await act(() => renderAt('/admissions/beds', 'doctor1'));
    expect(await screen.findByTestId('bed-202')).toBeInTheDocument();
    expect(screen.queryByTestId('bed-202-vacant')).not.toBeInTheDocument();
  });
});

describe('couples, merge and newborn registration', () => {
  it('links a wife and husband from the profile', async () => {
    const wife = freePatient('female');
    const husband = freePatient('male');
    const ui = await act(() => renderAt(`/patients/${wife.id}?tab=couples`, 'reception1'));
    await ui.user.click(await screen.findByTestId('add-couple'));
    const dialog = await screen.findByRole('dialog');
    await ui.user.type(within(dialog).getByRole('combobox', { name: 'الطرف الآخر' }), husband.mrn);
    await ui.user.click(await screen.findByRole('option', { name: new RegExp(husband.mrn) }));
    await ui.user.click(within(dialog).getByTestId('confirm-couple'));
    expect(await screen.findByTestId('couples-table')).toHaveTextContent(husband.mrn);
    expect(screen.queryByTestId('add-couple')).not.toBeInTheDocument();
  });

  it('shows the couple on both profiles and refuses a conflicting or same-sex couple (requirement 2)', async () => {
    const wife = freePatient('female');
    const husband = freePatient('male');
    await signInAs('reception1');
    const key = () => ({ 'Idempotency-Key': crypto.randomUUID() });
    const linked = await apiClient.POST('/v1/couples', {
      params: { header: key() },
      body: { wifePatientId: wife.id, husbandPatientId: husband.id },
    });
    expect(linked.response.status).toBe(201);
    expect(linked.data).toMatchObject({ wifePatientId: wife.id, husbandPatientId: husband.id });
    const otherWife = db.patients.find(
      (p) => p.status === 'active' && p.sex === 'female' && p.id !== wife.id,
    )!;
    const conflict = await apiClient.POST('/v1/couples', {
      params: { header: key() },
      body: { wifePatientId: otherWife.id, husbandPatientId: husband.id },
    });
    expect(conflict.response.status).toBe(409);
    const sameSex = await apiClient.POST('/v1/couples', {
      params: { header: key() },
      body: { wifePatientId: otherWife.id, husbandPatientId: wife.id },
    });
    expect(sameSex.response.status).toBeGreaterThanOrEqual(400);
    expect(
      db.atd.couples.filter(
        (c) => c.status === 'active' && [c.wifePatientId, c.husbandPatientId].includes(husband.id),
      ),
    ).toHaveLength(1);

    await act(() => renderAt(`/patients/${husband.id}?tab=couples`, 'reception1'));
    expect(await screen.findByTestId('couples-table')).toHaveTextContent(wife.mrn);
  });

  it('merges a duplicate after comparison and typed confirmation, and shows the audit line', async () => {
    const [survivor, duplicate] = db.patients.filter(
      (p) => p.status === 'active' && !db.atd.admissions.some((a) => a.patientId === p.id),
    );
    const ui = await act(() => renderAt(`/patients/${survivor!.id}`, 'admin1'));
    await ui.user.click(await screen.findByTestId('open-merge'));
    const dialog = await screen.findByRole('dialog');
    await ui.user.type(
      within(dialog).getByRole('combobox', { name: 'الملف المكرر' }),
      duplicate!.mrn,
    );
    await ui.user.click(await screen.findByRole('option', { name: new RegExp(duplicate!.mrn) }));
    expect(await within(dialog).findByTestId('merge-compare')).toBeInTheDocument();
    await ui.user.type(within(dialog).getByLabelText(/^سبب الدمج/), 'نفس المريضة سُجلت مرتين');
    await ui.user.type(within(dialog).getByLabelText(/^اكتب رقم ملف المكرر/), 'J-000');
    await ui.user.click(within(dialog).getByTestId('confirm-merge'));
    expect(await within(dialog).findByText(/غير مطابقة|لا تطابق|mismatch/i)).toBeInTheDocument();
    await ui.user.clear(within(dialog).getByLabelText(/^اكتب رقم ملف المكرر/));
    await ui.user.type(within(dialog).getByLabelText(/^اكتب رقم ملف المكرر/), duplicate!.mrn);
    await ui.user.click(within(dialog).getByTestId('confirm-merge'));
    expect(await screen.findByTestId('merge-history')).toHaveTextContent(duplicate!.mrn);
    expect(duplicate!.status).toBe('merged');
    expect(duplicate!.mergedIntoId).toBe(survivor!.id);
    expect(survivor!.identifiers.some((i) => i.system === 'MERGED_MRN')).toBe(true);
  });

  it('registers a newborn from the delivery record and links mother and child', async () => {
    const delivery = db.clinical.deliveries[0]!;
    const encounter = db.clinical.encounters.find((e) => e.patientId === delivery.patientId)!;
    const ui = await act(() =>
      renderAt(`/clinical/encounters/${encounter.id}?tab=obstetrics`, 'nurse1'),
    );
    await ui.user.click(await screen.findByTestId('register-newborn'));
    expect(await screen.findByRole('link', { name: 'فتح ملف المولود' })).toBeInTheDocument();
    const babyId = delivery.newborns[0]!.newbornPatientId!;
    const baby = db.patients.find((p) => p.id === babyId)!;
    expect(baby.fullNameAr).toMatch(/^مولود/);
    expect(
      db.relatedPersons.find((r) => r.patientId === babyId && r.relation === 'guardian')
        ?.linkedPatientId,
    ).toBe(delivery.patientId);
  });
});

describe('integration events', () => {
  it('lists the simulated cross-module events for the administrator', async () => {
    const ui = await act(() => renderAt('/integration/events', 'admin1'));
    const table = await screen.findByTestId('events-table');
    expect(table).toHaveTextContent('PatientAdmitted');
    await ui.user.selectOptions(screen.getByLabelText('الحدث'), 'PatientAdmitted');
    await waitFor(() =>
      expect(
        within(screen.getByTestId('events-table'))
          .getAllByRole('row')
          .slice(1)
          .every((r) => r.textContent.includes('PatientAdmitted')),
      ).toBe(true),
    );
  });
});

describe('admission details and lists', () => {
  it('adds and ends a companion, requests the packet again and opens the print view', async () => {
    const admission = db.atd.admissions[0]!;
    const ui = await act(() => renderAt(`/admissions/${admission.id}`, 'admission1'));
    await ui.user.click(await screen.findByRole('button', { name: 'إضافة مرافق' }));
    let dialog = await screen.findByRole('dialog');
    await ui.user.click(within(dialog).getByTestId('confirm-companion'));
    expect(await within(dialog).findAllByText(/مطلوب|غير صحيح/)).not.toHaveLength(0);
    await ui.user.type(within(dialog).getByLabelText(/^اسم المرافق/), 'هدى سمير');
    await ui.user.type(within(dialog).getByLabelText(/^الهاتف/), '01112345678');
    await ui.user.type(within(dialog).getByLabelText(/^صلة القرابة/), 'أخت');
    await ui.user.click(within(dialog).getByTestId('confirm-companion'));
    expect(await screen.findByTestId('companions')).toHaveTextContent('هدى سمير');
    await ui.user.click(screen.getByRole('button', { name: 'إنهاء الإقامة' }));
    await waitFor(() => expect(admission.companions[0]?.endedAt).not.toBeNull());
    const before = admission.packetRequestedAt;
    await ui.user.click(screen.getByRole('button', { name: 'إعادة الطلب' }));
    await waitFor(() => expect(admission.packetRequestedAt).not.toBe(before));
    await ui.user.click(screen.getByTestId('print-packet'));
    dialog = await screen.findByRole('dialog');
    const packet = within(dialog).getByTestId('packet-print');
    expect(packet).toHaveTextContent(admission.admissionNo);
    // Prototype paper layout: permit header, acknowledgement, door card and wristband.
    expect(packet).toHaveTextContent('مستشفى جايدا للنساء والتوليد والحقن المجهري');
    expect(packet).toHaveTextContent(`إذن دخول رقم ${admission.admissionNo}`);
    expect(packet).toHaveTextContent('إقرار بالموافقة على دخول المستشفى وتلقي العلاج');
    expect(within(packet).getByTestId('door-card')).toHaveTextContent('تنبيهات التمريض');
    expect(within(packet).getByTestId('wristband')).toHaveTextContent(
      `MRN: ${admission.patientMrn}`,
    );
    // Real Code 128 barcodes of the stored values (13 Dec), not text between bars.
    for (const doc of admission.packet) {
      const barcode = within(packet).getByTestId(`barcode-${doc.kind}`);
      const svg = barcode.querySelector('svg')!;
      expect(svg).toHaveAttribute('data-barcode', doc.barcode);
      expect(svg.querySelectorAll('rect').length).toBeGreaterThan(20);
      expect(barcode).toHaveTextContent(doc.barcode);
    }
    expect(packet).not.toHaveTextContent('||||');
    // Printing records a print request (nothing stored); the second print is a reprint.
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    await ui.user.click(within(dialog).getByRole('button', { name: 'طباعة / تصدير PDF' }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    expect(admission.packetPrints).toHaveLength(1);
    expect(admission.packetPrints[0]).toMatchObject({ isReprint: false, storedDocumentId: null });
    await ui.user.type(await within(dialog).findByTestId('reprint-reason'), 'سوار تالف');
    await ui.user.click(within(dialog).getByRole('button', { name: 'طباعة / تصدير PDF' }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(2));
    expect(admission.packetPrints[1]).toMatchObject({ isReprint: true, reason: 'سوار تالف' });
    print.mockRestore();
    await ui.user.click(within(dialog).getAllByRole('button', { name: 'إغلاق' }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const history = await screen.findByTestId('packet-prints');
    await waitFor(() =>
      expect(within(history).getAllByTestId('packet-print-record')).toHaveLength(2),
    );
    expect(history).toHaveTextContent('أُعيدت طباعتها');
    expect(history).toHaveTextContent('سوار تالف');
  });

  it('discharge administration lists only pending discharge requests and opens the exit dialog', async () => {
    const pending = db.atd.admissions[1]!;
    clinicallyClear(pending.encounterId!);
    const stillIn = db.atd.admissions.find((a) => a.status === 'admitted')!;
    const ui = await act(() => renderAt('/admissions/discharge', 'admission1'));
    expect(await screen.findByRole('heading', { level: 1, name: 'إدارة الخروج' })).toBeVisible();
    const table = await screen.findByTestId('discharge-table');
    expect(within(table).getByText(pending.admissionNo)).toBeInTheDocument();
    expect(within(table).queryByText(stillIn.admissionNo)).not.toBeInTheDocument();
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(
      db.atd.admissions.filter((a) => a.status === 'discharge_pending').length,
    );
    const process = within(table).getAllByTestId('process-discharge')[0]!;
    expect(process).toHaveTextContent('تنفيذ الخروج');
    await ui.user.click(within(rows[0]!).getByTestId('process-discharge'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText(/^نوع الخروج/)).toBeInTheDocument();
  });

  it('discharge administration hides Process discharge from users who cannot manage admissions', async () => {
    clinicallyClear(db.atd.admissions[1]!.encounterId!);
    await act(() => renderAt('/admissions/discharge', 'billing1'));
    await screen.findByTestId('discharge-table');
    expect(screen.queryByTestId('process-discharge')).not.toBeInTheDocument();
  });

  it('filters the admissions list by status and text', async () => {
    const ui = await act(() => renderAt('/admissions', 'admission1'));
    const table = await screen.findByTestId('admissions-table');
    expect(within(table).getAllByRole('row')).toHaveLength(4);
    await ui.user.selectOptions(screen.getByLabelText('الحالة'), 'discharged');
    expect(await screen.findByText('لا توجد حالات دخول')).toBeInTheDocument();
    await ui.user.selectOptions(screen.getByLabelText('الحالة'), '');
    await ui.user.type(screen.getByLabelText(/^ابحث بالاسم/), db.atd.admissions[0]!.patientMrn);
    await waitFor(() =>
      expect(within(screen.getByTestId('admissions-table')).getAllByRole('row')).toHaveLength(2),
    );
  });

  it('takes a bed out of service only with a reason, and returns it', async () => {
    const ui = await act(() => renderAt('/admissions/beds', 'admission1'));
    const tile = await screen.findByTestId('bed-203-B');
    await ui.user.click(within(tile).getByTestId('bed-203-B-out_of_service'));
    const dialog = await screen.findByRole('dialog');
    await ui.user.click(within(dialog).getByTestId('confirm-bed-status'));
    expect(await within(dialog).findAllByText(/مطلوب/)).not.toHaveLength(0);
    await ui.user.type(within(dialog).getByLabelText(/^سبب الإيقاف/), 'صيانة السرير');
    await ui.user.click(within(dialog).getByTestId('confirm-bed-status'));
    await waitFor(() => expect(screen.getByTestId('bed-203-B')).toHaveTextContent('خارج الخدمة'));
    await ui.user.click(screen.getByTestId('bed-203-B-vacant'));
    await ui.user.click(
      within(await screen.findByRole('dialog')).getByTestId('confirm-bed-status'),
    );
    await waitFor(() => expect(screen.getByTestId('bed-203-B')).toHaveTextContent('شاغر'));
    await ui.user.selectOptions(screen.getByLabelText('القسم'), 'ward-nicu');
    expect(screen.getByTestId('bed-summary')).toHaveTextContent('4 سرير شاغر من 4');
  });

  it('ends a couple record with a reason and shows the patient admissions tab', async () => {
    const wife = freePatient('female');
    const husband = freePatient('male');
    db.atd.couples.push({
      id: 'cpl-test',
      wifePatientId: wife.id,
      wifeNameAr: wife.fullNameAr,
      wifeMrn: wife.mrn,
      husbandPatientId: husband.id,
      husbandNameAr: husband.fullNameAr,
      husbandMrn: husband.mrn,
      status: 'active',
      linkedAt: '2026-12-01T08:00:00.000Z',
      linkedByNameAr: 'x',
      linkedByNameEn: 'x',
      endedAt: null,
      endReason: null,
      rowVersion: 1,
    });
    const ui = await act(() => renderAt(`/patients/${husband.id}?tab=couples`, 'admission1'));
    await ui.user.click(await screen.findByRole('button', { name: 'إنهاء' }));
    const dialog = await screen.findByRole('dialog');
    await ui.user.click(within(dialog).getByRole('button', { name: 'إنهاء' }));
    expect(await within(dialog).findAllByText(/مطلوب/)).not.toHaveLength(0);
    await ui.user.type(within(dialog).getByLabelText(/^السبب/), 'ربط بالخطأ');
    await ui.user.click(within(dialog).getByRole('button', { name: 'إنهاء' }));
    expect(await screen.findByText('ربط بالخطأ')).toBeInTheDocument();
    await ui.user.click(screen.getByRole('tab', { name: 'الدخول' }));
    expect(await screen.findByText('لا توجد حالات دخول')).toBeInTheDocument();
  });
});
