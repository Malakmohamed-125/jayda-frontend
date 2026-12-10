import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/lib/api/api-client';
import { isoToDmy } from '@/lib/dates/format';
import { db } from '@/mocks/db';
import { scenarios } from '@/mocks/scenarios/scenarios';
import { renderWithApp, signInAs } from '@/test/render';
import { patientAccessRoutes } from '@/features/patient-access/routes';
import { outpatientRoutes } from '../routes';

/** Outpatient workflows against the stateful mock API. Synthetic data only. */
type User = 'reception1' | 'doctor1' | 'nurse1' | 'manager1';
async function renderAt(path: string, username: User = 'reception1') {
  await signInAs(username);
  return renderWithApp(null, {
    path,
    routes: [
      {
        path: '/',
        children: [
          ...patientAccessRoutes,
          ...outpatientRoutes,
          // Stand-in for the Clinical Care encounter page (tested in its own feature).
          { path: 'clinical/encounters/:encounterId', element: <h1>encounter-opened</h1> },
        ],
      },
    ],
  });
}
type Ui = Awaited<ReturnType<typeof renderAt>>;

const verifiedPatient = () =>
  db.patients.find((p) => p.status === 'active' && p.verificationStatus === 'verified')!;
const todaysBooked = () => db.appointments.filter((a) => a.status === 'booked');

async function chooseClinicDoctor(ui: Ui) {
  // No clinic list since 10 Dec: the doctor decides the clinic.
  expect(screen.queryByLabelText(/^العيادة/)).toBeNull();
  await within(await screen.findByLabelText(/^الطبيب/)).findByRole('option', {
    name: 'د/ أسامه القاضي · عيادة النساء والتوليد',
  });
  await ui.user.selectOptions(screen.getByLabelText(/^الطبيب/), 'doc-1');
  await ui.user.selectOptions(screen.getByLabelText(/^نوع الموعد/), 'type-fu');
}

describe('booking', () => {
  it('books the first open slot for a preselected patient', async () => {
    const patient = verifiedPatient();
    const ui = await renderAt(`/outpatient/book?patientId=${patient.id}`);
    expect(await screen.findByTestId('selected-patient')).toHaveTextContent(patient.mrn);
    await chooseClinicDoctor(ui);
    const picker = await screen.findByTestId('slot-picker');
    const open = await within(picker).findAllByRole('button', { name: /متاح/ });
    await ui.user.click(open[0]!);
    expect(open[0]).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'التقاط صورة' })).toBeInTheDocument();
    expect(screen.getByTestId('booking-photo-camera')).toHaveAttribute('capture', 'environment');
    await ui.user.upload(
      screen.getByTestId('booking-photo-library'),
      new File([new Uint8Array([137, 80, 78, 71])], 'referral.png', { type: 'image/png' }),
    );
    expect(await screen.findByAltText('الصورة المرفقة بالحجز')).toBeInTheDocument();
    const before = db.appointments.length;
    const confirm = screen.getByRole('button', { name: 'تأكيد الحجز' });
    expect(confirm).toHaveAttribute('data-ready', 'true');
    await ui.user.click(confirm);
    expect(await screen.findByTestId('booking-confirmed')).toHaveTextContent(patient.mrn);
    expect(db.appointments).toHaveLength(before + 1);
    expect(db.appointments.at(-1)).toMatchObject({
      patientId: patient.id,
      isOverbook: false,
      typeId: 'type-fu',
    });
    expect(db.appointments.at(-1)?.attachmentImage).toMatch(/^data:image\/png;base64,/);
  });

  it('shows only the reason, no doctors and no slots, when the clinic does not accept the patient (CL-07, CL-17)', async () => {
    const man = db.patients.find(
      (p) => p.status === 'active' && p.verificationStatus === 'verified' && p.sex === 'male',
    )!;
    const ui = await renderAt(`/outpatient/book?patientId=${man.id}`);
    await screen.findByTestId('selected-patient');
    await within(await screen.findByLabelText(/^التخصص/)).findByRole('option', {
      name: 'النساء والتوليد',
    });
    // Without a specialty, only doctors whose clinic accepts him are listed.
    expect(
      within(screen.getByLabelText(/^الطبيب/))
        .getAllByRole('option')
        .map((o) => o.getAttribute('value')),
    ).toEqual(['', 'doc-4', 'doc-5']);
    await ui.user.selectOptions(screen.getByLabelText(/^التخصص/), 'spec-gyn');
    expect(await screen.findByTestId('clinic-not-eligible')).toHaveTextContent(
      'هذه العيادة تستقبل الإناث فقط.',
    );
    const doctor = screen.getByLabelText(/^الطبيب/);
    expect(doctor).toBeDisabled();
    expect(within(doctor).getAllByRole('option')).toHaveLength(1); // only "choose…"
    expect(screen.queryByTestId('slot-picker')).not.toBeInTheDocument();

    // Andrology is fine for him: the notice goes away and his doctors appear.
    await ui.user.selectOptions(screen.getByLabelText(/^التخصص/), 'spec-andro');
    expect(screen.queryByTestId('clinic-not-eligible')).not.toBeInTheDocument();
    expect(within(screen.getByLabelText(/^الطبيب/)).getAllByRole('option')).toHaveLength(3);
  });

  it('the server refuses a booking that bypasses the clinic rules', async () => {
    const man = db.patients.find((p) => p.status === 'active' && p.sex === 'male')!;
    await signInAs('reception1');
    const slot = db.slots.find((s) => s.clinicId === 'cl-gyn' && s.status === 'open')!;
    const response = await fetch('/api/v1/outpatient/appointments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'cl-07-test' },
      body: JSON.stringify({
        patientId: man.id,
        slotId: slot.id,
        typeId: 'type-new',
        source: 'reception',
      }),
    });
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      code: 'CLINIC_NOT_ELIGIBLE',
      errors: [{ field: 'sex' }],
    });
  });

  it('finds a patient with the search combobox', async () => {
    const patient = verifiedPatient();
    const ui = await renderAt('/outpatient/book');
    const box = await screen.findByRole('combobox', { name: 'المريض' });
    await ui.user.type(box, patient.mrn);
    const option = await screen.findByRole('option', { name: new RegExp(patient.mrn) });
    await ui.user.click(option);
    expect(await screen.findByTestId('selected-patient')).toHaveTextContent(patient.fullNameAr);
    expect(ui.router.state.location.search).toContain(`patientId=${patient.id}`);
  });

  it('quick-registers an unverified patient from booking and selects them', async () => {
    const ui = await renderAt('/outpatient/book');
    await ui.user.type(await screen.findByRole('combobox', { name: 'المريض' }), 'ريم سامي فؤاد');
    await ui.user.click(screen.getByRole('button', { name: 'تسجيل سريع لمريض جديد' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText(/الاسم بالعربية/)).toHaveValue('ريم سامي فؤاد');
    await ui.user.click(within(dialog).getByRole('button', { name: 'تسجيل واختيار المريض' }));
    expect(within(dialog).getByLabelText(/رقم الموبايل/)).toHaveAttribute('aria-invalid', 'true');
    await ui.user.type(within(dialog).getByLabelText(/رقم الموبايل/), '01155556666');
    await ui.user.type(within(dialog).getByLabelText(/تاريخ الميلاد/), '04/03/1992');
    await ui.user.selectOptions(within(dialog).getByLabelText(/^النوع/), 'female');
    await ui.user.click(within(dialog).getByRole('button', { name: 'تسجيل واختيار المريض' }));
    expect(await screen.findByTestId('selected-patient')).toHaveTextContent('ريم سامي فؤاد');
    const created = db.patients.at(-1)!;
    expect(created).toMatchObject({
      fullNameAr: 'ريم سامي فؤاد',
      verificationStatus: 'unverified',
    });
    expect(screen.getByTestId('selected-patient')).toHaveTextContent('غير موثق');
  });

  it('offers the existing record when a quick registration looks like a duplicate', async () => {
    const existing = db.patients.find((p) => p.status === 'active' && p.nationalId)!;
    const ui = await renderAt('/outpatient/book');
    await ui.user.click(await screen.findByRole('button', { name: 'تسجيل سريع لمريض جديد' }));
    const dialog = await screen.findByRole('dialog');
    await ui.user.type(within(dialog).getByLabelText(/الاسم بالعربية/), 'اسم مختلف تماما');
    await ui.user.type(within(dialog).getByLabelText(/رقم الموبايل/), '01155556666');
    await ui.user.type(within(dialog).getByLabelText(/الرقم القومي/), existing.nationalId!);
    await ui.user.type(
      within(dialog).getByLabelText(/تاريخ الميلاد/),
      isoToDmy(existing.birthDate),
    );
    await ui.user.selectOptions(within(dialog).getByLabelText(/^النوع/), existing.sex);
    const before = db.patients.length;
    await ui.user.click(within(dialog).getByRole('button', { name: 'تسجيل واختيار المريض' }));
    const list = await within(dialog).findByTestId('quick-duplicates');
    expect(list).toHaveTextContent(existing.mrn);
    await ui.user.click(within(list).getByRole('button', { name: 'اختيار هذا المريض' }));
    expect(await screen.findByTestId('selected-patient')).toHaveTextContent(existing.mrn);
    expect(db.patients).toHaveLength(before);
  });

  it('locks doctor, type and slot until a patient is chosen, and keeps Confirm grey', async () => {
    const ui = await renderAt('/outpatient/book');
    await screen.findByRole('combobox', { name: 'المريض' });
    const before = db.appointments.length;
    const confirm = screen.getByRole('button', { name: 'تأكيد الحجز' });
    expect(confirm).toHaveAttribute('data-ready', 'false');
    expect(confirm).toHaveAccessibleDescription(/4/);
    // No patient yet: specialty, doctor, type and time are locked (10 Dec).
    expect(screen.getByTestId('patient-first')).toBeInTheDocument();
    expect(screen.getByLabelText(/^التخصص/)).toBeDisabled();
    expect(screen.getByLabelText(/^الطبيب/)).toBeDisabled();
    expect(screen.getByLabelText(/^نوع الموعد/)).toBeDisabled();
    expect(screen.queryByTestId('slot-picker')).not.toBeInTheDocument();
    await ui.user.click(confirm);
    expect(db.appointments).toHaveLength(before);
    ui.unmount();

    // With a patient they open; Confirm still marks the missing doctor.
    const withPatient = await renderAt(`/outpatient/book?patientId=${verifiedPatient().id}`);
    await screen.findByTestId('selected-patient');
    expect(screen.queryByTestId('patient-first')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^الطبيب/)).toBeEnabled();
    await withPatient.user.click(screen.getByRole('button', { name: 'تأكيد الحجز' }));
    expect(screen.getByLabelText(/^الطبيب/)).toHaveAttribute('aria-invalid', 'true');
    expect(db.appointments).toHaveLength(before);
  });

  it('shows one day at a time, always lists today and never offers a slot that has started', async () => {
    const ui = await renderAt(`/outpatient/book?patientId=${verifiedPatient().id}`);
    await chooseClinicDoctor(ui);
    const picker = await screen.findByTestId('slot-picker');
    const today = within(picker).getByTestId('slot-day-2026-12-07');
    expect(today).toHaveTextContent('اليوم');
    expect(today).toHaveAttribute('aria-pressed', 'true');
    const shown = await within(picker).findAllByRole('button', { name: /متاح|محجوز/ });
    const ids = shown.map((b) => b.getAttribute('data-slot-id') ?? '');
    const slots = db.slots.filter((s) => ids.includes(s.id));
    expect(slots).toHaveLength(shown.length);
    // Only today's slots, and none that started before 09:00 Cairo (07:00 UTC).
    expect(slots.every((s) => s.startsAt.startsWith('2026-12-07'))).toBe(true);
    expect(slots.every((s) => s.startsAt > '2026-12-07T07:00:00.000Z')).toBe(true);
    // Another day shows only that day's slots.
    await ui.user.click(within(picker).getByTestId('slot-day-2026-12-08'));
    const next = await within(picker).findAllByRole('button', { name: /متاح/ });
    expect(next.every((b) => (b.getAttribute('data-slot-id') ?? '').includes('2026-12-08'))).toBe(
      true,
    );
  });

  it('keeps today in the list after its last slot has passed', async () => {
    vi.setSystemTime(new Date('2026-12-07T18:00:00.000Z'));
    try {
      const ui = await renderAt(`/outpatient/book?patientId=${verifiedPatient().id}`);
      await chooseClinicDoctor(ui);
      const picker = await screen.findByTestId('slot-picker');
      const today = await within(picker).findByTestId('slot-day-2026-12-07');
      expect(today).toBeEnabled();
      // The first day that still has a free slot opens by default.
      expect(within(picker).getByTestId('slot-day-2026-12-08')).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await ui.user.click(today);
      expect(await within(picker).findByTestId('slot-day-empty')).toHaveTextContent(
        'انتهت مواعيد اليوم',
      );
      expect(within(picker).queryAllByRole('button', { name: /متاح/ })).toHaveLength(0);
    } finally {
      vi.setSystemTime(new Date('2026-12-07T07:00:00.000Z'));
    }
  });

  it('refreshes availability when another user takes the slot first', async () => {
    const ui = await renderAt(`/outpatient/book?patientId=${verifiedPatient().id}`);
    await chooseClinicDoctor(ui);
    const picker = await screen.findByTestId('slot-picker');
    const open = await within(picker).findAllByRole('button', { name: /متاح/ });
    await ui.user.click(open[0]!);
    // Concurrent booking by another receptionist.
    const slotLabel = open[0]!.getAttribute('aria-label')!;
    const slot = db.slots.find((s) => s.id === open[0]!.getAttribute('data-slot-id'))!;
    slot.bookedCount = slot.capacity;
    slot.status = 'booked';
    await ui.user.click(screen.getByRole('button', { name: 'تأكيد الحجز' }));
    expect(await screen.findByText(/تم حجز هذا الموعد للتو/)).toBeInTheDocument();
    await waitFor(() =>
      expect(within(picker).queryByRole('button', { name: slotLabel })).not.toBeInTheDocument(),
    );
    expect(screen.queryByTestId('booking-summary')).not.toBeInTheDocument();
  });

  it('offers full slots as overbook only to users allowed to overbook', async () => {
    const reception = await renderAt(`/outpatient/book?patientId=${verifiedPatient().id}`);
    await chooseClinicDoctor(reception);
    let picker = await screen.findByTestId('slot-picker');
    await within(picker).findAllByRole('button', { name: /محجوز بالكامل/ });
    expect(within(picker).queryAllByRole('button', { name: /الحجز الإضافي/ })).toHaveLength(0);
    reception.unmount();

    const manager = await renderAt(
      `/outpatient/book?patientId=${verifiedPatient().id}`,
      'manager1',
    );
    await chooseClinicDoctor(manager);
    picker = await screen.findByTestId('slot-picker');
    const overbook = await within(picker).findAllByRole('button', { name: /الحجز الإضافي/ });
    await manager.user.click(overbook[0]!);
    await manager.user.click(screen.getByRole('button', { name: 'تأكيد الحجز' }));
    await screen.findByTestId('booking-confirmed');
    expect(db.appointments.at(-1)?.isOverbook).toBe(true);
  });
});

describe('appointments day list', () => {
  it("shows today's appointments with status and actions", async () => {
    await renderAt('/outpatient/appointments');
    const table = await screen.findByTestId('appointments-table');
    expect(within(table).getAllByRole('row')).toHaveLength(todaysBooked().length + 1);
    expect(within(table).getAllByText('محجوز').length).toBeGreaterThan(0);
  });

  it('checks in a verified patient after the identity confirmation', async () => {
    const appointment = todaysBooked().find(
      (a) => db.patients.find((p) => p.id === a.patientId)?.verificationStatus === 'verified',
    )!;
    const ui = await renderAt('/outpatient/appointments');
    const row = await screen.findByTestId(`appointment-${appointment.id}`);
    await ui.user.click(within(row).getByRole('button', { name: /^تسجيل حضور/ }));
    const dialog = await screen.findByRole('dialog');
    await ui.user.click(within(dialog).getByRole('button', { name: 'تسجيل الحضور' }));
    expect(within(dialog).getByText('يجب تأكيد هوية المريض')).toBeInTheDocument();
    await ui.user.click(within(dialog).getByRole('checkbox'));
    await ui.user.click(within(dialog).getByRole('button', { name: 'تسجيل الحضور' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(db.appointments.find((a) => a.id === appointment.id)?.status).toBe('arrived');
    expect(db.queue.some((e) => e.appointmentId === appointment.id && e.state === 'waiting')).toBe(
      true,
    );
    await waitFor(() => expect(within(row).getByText('حضر')).toBeInTheDocument());
  });

  it('blocks check-in for an unverified patient and links to verification', async () => {
    const appointment = todaysBooked()[0]!;
    const patient = db.patients.find((p) => p.id === appointment.patientId)!;
    patient.verificationStatus = 'unverified';
    appointment.patientVerificationStatus = 'unverified';
    const ui = await renderAt('/outpatient/appointments');
    const row = await screen.findByTestId(`appointment-${appointment.id}`);
    await ui.user.click(within(row).getByRole('button', { name: /^تسجيل حضور/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/ملف المريض غير موثق/)).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'فتح ملف المريض للتحقق' })).toHaveAttribute(
      'href',
      `/patients/${patient.id}/edit`,
    );
    expect(within(dialog).getByRole('button', { name: 'تسجيل الحضور' })).toBeDisabled();
  });

  it('cancels with a mandatory reason and releases the slot', async () => {
    const appointment = todaysBooked()[0]!;
    const slot = db.slots.find((s) => s.id === appointment.slotId)!;
    const ui = await renderAt('/outpatient/appointments');
    const row = await screen.findByTestId(`appointment-${appointment.id}`);
    await ui.user.click(within(row).getByRole('button', { name: /^إلغاء/ }));
    const dialog = await screen.findByRole('dialog');
    await ui.user.click(within(dialog).getByRole('button', { name: 'تأكيد الإلغاء' }));
    expect(within(dialog).getByLabelText(/سبب الإلغاء/)).toHaveAttribute('aria-invalid', 'true');
    await ui.user.selectOptions(within(dialog).getByLabelText(/سبب الإلغاء/), 'patient_request');
    await ui.user.type(within(dialog).getByLabelText(/تفاصيل السبب/), 'المريضة مسافرة');
    await ui.user.click(within(dialog).getByRole('button', { name: 'تأكيد الإلغاء' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(db.appointments.find((a) => a.id === appointment.id)).toMatchObject({
      status: 'cancelled',
      cancelReasonCode: 'patient_request',
    });
    expect(slot.bookedCount).toBe(0);
  });

  it('reschedules to another slot', async () => {
    const appointment = todaysBooked()[0]!;
    const ui = await renderAt('/outpatient/appointments');
    const row = await screen.findByTestId(`appointment-${appointment.id}`);
    await ui.user.click(within(row).getByRole('button', { name: /^إعادة جدولة/ }));
    const dialog = await screen.findByRole('dialog');
    const open = await within(dialog).findAllByRole('button', { name: /متاح/ });
    await ui.user.click(open[0]!);
    await ui.user.click(within(dialog).getByRole('button', { name: 'تأكيد الموعد الجديد' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const old = db.appointments.find((a) => a.id === appointment.id)!;
    expect(old.rescheduledToId).toBeTruthy();
  });

  it('shows the appointment history', async () => {
    const appointment = todaysBooked()[0]!;
    const ui = await renderAt('/outpatient/appointments');
    const row = await screen.findByTestId(`appointment-${appointment.id}`);
    await ui.user.click(within(row).getByRole('button', { name: /^التفاصيل/ }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('تم الحجز')).toBeInTheDocument();
  });
});

describe('queue', () => {
  async function checkInFirstVerified() {
    const appointment = todaysBooked().find(
      (a) => db.patients.find((p) => p.id === a.patientId)?.verificationStatus === 'verified',
    )!;
    const { checkInAppointment } = await import('../api/outpatient.api');
    await checkInAppointment(appointment.id, appointment.rowVersion, crypto.randomUUID());
    return appointment;
  }

  it('moves a patient through the provisional queue states', async () => {
    await signInAs('reception1');
    const appointment = await checkInFirstVerified();
    const ui = await renderAt('/outpatient/queue');
    const entry = db.queue.find((e) => e.appointmentId === appointment.id)!;
    const row = await screen.findByTestId(`queue-${entry.id}`);
    expect(within(row).getByText('في الانتظار')).toBeInTheDocument();
    await ui.user.click(within(row).getByRole('button', { name: /^نداء/ }));
    await waitFor(() => expect(within(row).getByText('تم النداء')).toBeInTheDocument());
    await ui.user.click(within(row).getByRole('button', { name: /^بدء الكشف/ }));
    await waitFor(() => expect(within(row).getByText('في الكشف')).toBeInTheDocument());
    expect(within(row).queryByRole('button', { name: /^نداء/ })).not.toBeInTheDocument();
    await ui.user.click(within(row).getByRole('button', { name: /^إنهاء الكشف/ }));
    await waitFor(() => expect(within(row).getByText('انتهى')).toBeInTheDocument());
    expect(db.appointments.find((a) => a.id === appointment.id)?.status).toBe('completed');
  });

  it('keeps showing the last queue and warns when refreshing fails', async () => {
    await signInAs('reception1');
    await checkInFirstVerified();
    const ui = await renderAt('/outpatient/queue');
    await screen.findByTestId('queue-table');
    scenarios.failNext({
      kind: 'unavailable',
      method: 'GET',
      path: '/v1/outpatient/queue',
      times: 5,
    });
    await ui.user.click(screen.getByRole('button', { name: 'تحديث' }));
    expect(
      await screen.findByText(/البيانات المعروضة قد تكون قديمة/, {}, { timeout: 10_000 }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('queue-table')).toBeInTheDocument();
  });

  it('adds a verified walk-in patient', async () => {
    const patient = verifiedPatient();
    const ui = await renderAt('/outpatient/queue');
    await ui.user.click(await screen.findByRole('button', { name: 'إضافة مريض بدون موعد' }));
    const dialog = await screen.findByRole('dialog');
    await ui.user.type(within(dialog).getByRole('combobox', { name: 'المريض' }), patient.mrn);
    await ui.user.click(
      await within(dialog).findByRole('option', { name: new RegExp(patient.mrn) }),
    );
    await within(dialog).findByTestId('selected-patient');
    await ui.user.selectOptions(within(dialog).getByLabelText(/^العيادة/), 'cl-gyn');
    await ui.user.selectOptions(within(dialog).getByLabelText(/^الطبيب/), 'doc-1');
    await ui.user.click(within(dialog).getByRole('checkbox'));
    await ui.user.click(within(dialog).getByRole('button', { name: 'إضافة للطابور' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(db.queue.some((e) => e.patientId === patient.id && e.isWalkIn)).toBe(true);
  });
});

describe("doctor's work from the waiting queue", () => {
  it('calls, starts and opens the consultation from the waiting queue', async () => {
    await signInAs('reception1');
    const appointment = todaysBooked().find(
      (a) =>
        a.doctorId === 'doc-1' &&
        db.patients.find((p) => p.id === a.patientId)?.verificationStatus === 'verified',
    )!;
    const { checkInAppointment, transitionQueueEntry } = await import('../api/outpatient.api');
    const result = await checkInAppointment(
      appointment.id,
      appointment.rowVersion,
      crypto.randomUUID(),
    );
    const called = await transitionQueueEntry(
      result.queueEntry.id,
      { to: 'called', rowVersion: result.queueEntry.rowVersion },
      crypto.randomUUID(),
    );
    const ui = await act(() => renderAt('/outpatient/queue?doctorId=doc-1', 'doctor1'));
    const row = await screen.findByTestId(`queue-${result.queueEntry.id}`);
    expect(called.state).toBe('called');
    await ui.user.click(within(row).getByRole('button', { name: /^بدء الكشف/ }));
    await waitFor(() =>
      expect(db.queue.find((e) => e.id === result.queueEntry.id)?.state).toBe('in_consultation'),
    );
    await ui.user.click(await within(row).findByTestId('open-consultation'));
    expect(
      await screen.findByRole('heading', { name: 'encounter-opened' }, { timeout: 4000 }),
    ).toBeInTheDocument();
  });

  it('has no separate My clinic day page any more', () => {
    const paths = outpatientRoutes.flatMap((r) => (r.children ?? []).map((c) => c.path));
    expect(paths).not.toContain('outpatient/my-day');
    expect(paths).toContain('outpatient/queue');
  });
});

describe('visit billing and episode link (requirements 3.3 and 3.4)', () => {
  const femaleVerified = () =>
    db.patients.find(
      (p) => p.status === 'active' && p.verificationStatus === 'verified' && p.sex === 'female',
    )!;

  it('books with an insurer, a company name, a price tier and an IVF cycle link', async () => {
    const patient = femaleVerified();
    db.ivfCycles.push({
      id: 'IVF-T-1',
      patientId: patient.id,
      label: 'Cycle 1',
      status: 'active',
    });
    const ui = await renderAt(`/outpatient/book?patientId=${patient.id}`);
    await chooseClinicDoctor(ui);
    const picker = await screen.findByTestId('slot-picker');
    const open = await within(picker).findAllByRole('button', { name: /متاح/ });
    await ui.user.click(open[0]!);
    await within(await screen.findByTestId('contract-client')).findAllByRole('option');
    await ui.user.selectOptions(screen.getByTestId('contract-client'), 'cc-ins-a');
    await ui.user.selectOptions(screen.getByTestId('price-tier'), 'pt-prem');
    const confirm = screen.getByRole('button', { name: 'تأكيد الحجز' });
    // A company name is required once an insurer is chosen.
    expect(confirm).toHaveAttribute('data-ready', 'false');
    await ui.user.type(screen.getByTestId('visit-payer-name'), 'Misr Insurance');
    await within(await screen.findByTestId('episode-link')).findByRole('option', {
      name: 'دورة حقن مجهري · Cycle 1',
    });
    await ui.user.selectOptions(screen.getByTestId('episode-link'), 'ivf_cycle:IVF-T-1');
    expect(confirm).toHaveAttribute('data-ready', 'true');
    await ui.user.click(confirm);
    expect(await screen.findByTestId('booking-confirmed')).toBeInTheDocument();
    expect(db.appointments.at(-1)).toMatchObject({
      patientId: patient.id,
      contractClientId: 'cc-ins-a',
      priceTierId: 'pt-prem',
      payerName: 'Misr Insurance',
      episode: { type: 'ivf_cycle', id: 'IVF-T-1' },
    });
  });

  it('check-in opens the visit with the billing and episode of the appointment', async () => {
    const appointment = todaysBooked().find(
      (a) => db.patients.find((p) => p.id === a.patientId)?.verificationStatus === 'verified',
    )!;
    db.ivfCycles.push({
      id: 'IVF-T-2',
      patientId: appointment.patientId,
      label: 'Cycle 2',
      status: 'active',
    });
    Object.assign(appointment, {
      contractClientId: 'cc-co-b',
      priceTierId: 'pt-prem',
      payerName: 'Acme Co',
      episode: { type: 'ivf_cycle', id: 'IVF-T-2', label: 'Cycle 2' },
    });
    const ui = await renderAt('/outpatient/appointments');
    const row = await screen.findByTestId(`appointment-${appointment.id}`);
    await ui.user.click(within(row).getByRole('button', { name: /^تسجيل حضور/ }));
    const dialog = await screen.findByRole('dialog');
    await ui.user.click(within(dialog).getByRole('checkbox'));
    await ui.user.click(within(dialog).getByRole('button', { name: 'تسجيل الحضور' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const visit = db.visits.find((v) => v.appointmentId === appointment.id)!;
    expect(visit).toMatchObject({
      visitType: 'outpatient',
      payerName: 'Acme Co',
      priceTierNameEn: 'Premium',
      episode: { type: 'ivf_cycle', id: 'IVF-T-2' },
    });
    expect(visit.contractClientNameAr).toBeTruthy();
    expect(visit.specialtyNameAr).toBeTruthy();
    expect(visit.attendingDoctorNameAr).toBeTruthy();
  });

  it('a walk-in visit defaults to self-pay and the standard tier', async () => {
    const patient = verifiedPatient();
    const ui = await renderAt('/outpatient/queue');
    await ui.user.click(await screen.findByRole('button', { name: 'إضافة مريض بدون موعد' }));
    const dialog = await screen.findByRole('dialog');
    await ui.user.type(within(dialog).getByRole('combobox', { name: 'المريض' }), patient.mrn);
    await ui.user.click(
      await within(dialog).findByRole('option', { name: new RegExp(patient.mrn) }),
    );
    await within(dialog).findByTestId('selected-patient');
    await ui.user.selectOptions(within(dialog).getByLabelText(/^العيادة/), 'cl-gyn');
    await ui.user.selectOptions(within(dialog).getByLabelText(/^الطبيب/), 'doc-1');
    await within(dialog).findByTestId('visit-billing');
    await ui.user.click(within(dialog).getByRole('checkbox'));
    await ui.user.click(within(dialog).getByRole('button', { name: 'إضافة للطابور' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const visit = db.visits.filter((v) => v.patientId === patient.id).at(-1)!;
    expect(visit).toMatchObject({
      visitType: 'outpatient',
      priceTierNameEn: 'Standard',
      payerName: null,
      episode: null,
    });
    expect(visit.contractClientNameAr).toBeTruthy();
  });

  it('the server refuses an episode that belongs to another patient', async () => {
    const a = femaleVerified();
    const b = db.patients.find((p) => p.status === 'active' && p.id !== a.id)!;
    db.ivfCycles.push({ id: 'IVF-T-3', patientId: b.id, label: 'x', status: 'active' });
    await signInAs('reception1');
    const res = await apiClient.POST('/v1/outpatient/queue/walk-ins', {
      params: { header: { 'Idempotency-Key': 'k-ep-1' } },
      body: {
        patientId: a.id,
        clinicId: 'cl-gyn',
        doctorId: 'doc-1',
        identityVerified: true,
        episode: { type: 'ivf_cycle', id: 'IVF-T-3', label: null },
      },
    });
    expect(res.response.status).toBe(400);
  });
});
