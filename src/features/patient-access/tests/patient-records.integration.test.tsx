import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { db } from '@/mocks/db';
import { scenarios } from '@/mocks/scenarios/scenarios';
import { renderWithApp, signInAs } from '@/test/render';
import { patientAccessRoutes } from '../routes';

/** Search, profile, edit and related persons against the stateful mock API. Synthetic data only. */
async function renderAt(
  path: string,
  username: 'reception1' | 'nurse1' | 'doctor1' = 'reception1',
) {
  await signInAs(username);
  return renderWithApp(null, { path, routes: [{ path: '/', children: patientAccessRoutes }] });
}

const activePatient = () => db.patients.find((p) => p.status === 'active')!;

describe('patient search', () => {
  it('lists patients with masked national IDs and loads more pages with a cursor', async () => {
    const { user } = await renderAt('/patients');
    const table = await screen.findByTestId('patient-results');
    expect(within(table).getAllByRole('row')).toHaveLength(21); // header + 20
    expect(screen.getByRole('status')).toHaveTextContent(`20 من ${String(db.patients.length)}`);
    expect(table.textContent).not.toMatch(/\d{14}/); // full national IDs never appear in lists
    await user.click(screen.getByRole('button', { name: 'عرض المزيد' }));
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(41));
  });

  it('searches by MRN and keeps the query in the URL', async () => {
    const target = activePatient();
    const { user, router } = await renderAt('/patients');
    await user.type(await screen.findByLabelText('بحث عن مريض'), target.mrn);
    await waitFor(() => expect(router.state.location.search).toContain(`q=${target.mrn}`));
    // Re-query the table inside waitFor: the filtered result can replace the first-page table,
    // and under coverage instrumentation the debounced search can take longer than 1 s.
    await waitFor(
      () =>
        expect(within(screen.getByTestId('patient-results')).getAllByRole('row')).toHaveLength(2),
      { timeout: 5000 },
    );
    const table = screen.getByTestId('patient-results');
    expect(within(table).getByRole('link', { name: target.fullNameAr })).toHaveAttribute(
      'href',
      `/patients/${target.id}`,
    );
  });

  it('restores filters from the URL and shows an empty state', async () => {
    await renderAt('/patients?q=zzzz-none&status=active');
    expect(await screen.findByText('لا يوجد مريض مطابق')).toBeInTheDocument();
    expect(screen.getByLabelText('حالة الملف')).toHaveValue('active');
  });

  it('asks for at least two characters', async () => {
    const { user } = await renderAt('/patients');
    await user.type(await screen.findByLabelText('بحث عن مريض'), 'ا');
    expect(screen.getByText('اكتب حرفين على الأقل')).toBeInTheDocument();
  });

  it('shows a retryable error when the service is unavailable', async () => {
    scenarios.failNext({ kind: 'unavailable', method: 'GET', path: '/v1/patients', times: 3 });
    await renderAt('/patients');
    expect(await screen.findByRole('alert', {}, { timeout: 10_000 })).toHaveTextContent(
      'الخدمة غير متاحة',
    );
    expect(screen.getByRole('button', { name: 'إعادة المحاولة' })).toBeInTheDocument();
  });
});

describe('patient profile', () => {
  it('shows the identity banner, details and tabs', async () => {
    const patient = activePatient();
    const { user } = await renderAt(`/patients/${patient.id}`);
    const banner = await screen.findByTestId('patient-identity-banner');
    expect(banner).toHaveTextContent(patient.mrn);
    expect(banner).toHaveTextContent(patient.fullNameAr);
    await user.click(screen.getByRole('tab', { name: 'الزيارات' }));
    await user.click(screen.getByRole('tab', { name: 'المواعيد' }));
    expect(await screen.findByRole('tabpanel')).toBeInTheDocument();
  });

  it('shows a not-found state for an unknown patient', async () => {
    await renderAt('/patients/pat-9999');
    expect(await screen.findByText('ملف المريض غير موجود')).toBeInTheDocument();
  });

  it('warns about a deceased patient and hides edit and booking actions', async () => {
    const deceased = db.patients.find((p) => p.status === 'deceased')!;
    await renderAt(`/patients/${deceased.id}`);
    expect(await screen.findByText(/مسجل كمتوفى/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'تعديل البيانات' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'حجز موعد' })).not.toBeInTheDocument();
  });

  it('hides actions the user is not permitted to perform', async () => {
    await renderAt(`/patients/${activePatient().id}`, 'nurse1');
    await screen.findByTestId('patient-identity-banner');
    expect(screen.queryByRole('link', { name: 'تعديل البيانات' })).not.toBeInTheDocument();
  });
});

describe('related persons', () => {
  it('adds, edits and removes a related person', async () => {
    const patient = activePatient();
    const { user } = await renderAt(`/patients/${patient.id}?tab=related`);
    const before = db.relatedPersons.filter((r) => r.patientId === patient.id).length;

    await user.click(await screen.findByRole('button', { name: 'إضافة قريب / ضامن' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'حفظ' }));
    expect(await within(dialog).findAllByText('هذا الحقل مطلوب')).not.toHaveLength(0);
    await user.selectOptions(within(dialog).getByLabelText(/صلة القرابة/), 'spouse');
    await user.type(within(dialog).getByLabelText(/^الاسم/), 'محمود سامي علي');
    await user.type(within(dialog).getByLabelText(/الموبايل/), '01099998888');
    await user.click(within(dialog).getByLabelText('ضامن مالي'));
    await user.click(within(dialog).getByRole('button', { name: 'حفظ' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('محمود سامي علي')).toBeInTheDocument();
    expect(db.relatedPersons.filter((r) => r.patientId === patient.id)).toHaveLength(before + 1);

    await user.click(screen.getByRole('button', { name: 'تعديل: محمود سامي علي' }));
    const editDialog = await screen.findByRole('dialog');
    const name = within(editDialog).getByLabelText(/^الاسم/);
    await user.clear(name);
    await user.type(name, 'محمود سامي عبد الله');
    await user.click(within(editDialog).getByRole('button', { name: 'حفظ' }));
    expect(await screen.findByText('محمود سامي عبد الله')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'حذف: محمود سامي عبد الله' }));
    await user.click(await screen.findByRole('button', { name: 'حذف' }));
    await waitFor(() => expect(screen.queryByText('محمود سامي عبد الله')).not.toBeInTheDocument());
    expect(db.relatedPersons.filter((r) => r.patientId === patient.id)).toHaveLength(before);
  });

  it('refuses the patient’s own national ID for a guarantor, in the form and on the server (CL-12)', async () => {
    const patient = activePatient();
    const { user } = await renderAt(`/patients/${patient.id}?tab=related`);
    const before = db.relatedPersons.length;
    await user.click(await screen.findByRole('button', { name: 'إضافة قريب / ضامن' }));
    const dialog = await screen.findByRole('dialog');
    await user.selectOptions(within(dialog).getByLabelText(/صلة القرابة/), 'guarantor');
    await user.type(within(dialog).getByLabelText(/^الاسم/), 'محمود سامي علي');
    await user.type(within(dialog).getByLabelText(/الرقم القومي/), patient.nationalId!);
    await user.click(within(dialog).getByRole('button', { name: 'حفظ' }));
    expect(
      await within(dialog).findByText('هذا هو الرقم القومي للمريض نفسه؛ أدخل رقم القريب'),
    ).toBeInTheDocument();
    expect(db.relatedPersons).toHaveLength(before);

    // The mock server enforces the same rule for any client that bypasses the form.
    const response = await fetch(`/api/v1/patients/${patient.id}/related-persons`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'cl-12-test' },
      body: JSON.stringify({
        relation: 'guarantor',
        fullName: 'محمود سامي علي',
        nationalId: patient.nationalId,
        phone: null,
        isGuarantor: true,
        isConsentSignatory: false,
        linkedPatientId: null,
      }),
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      errors: [{ field: 'nationalId', code: 'same_as_patient' }],
    });
  });
});

describe('patient edit', () => {
  it('saves changes and returns to the profile', async () => {
    const patient = activePatient();
    const { user, router } = await renderAt(`/patients/${patient.id}/edit`);
    const occupation = await screen.findByLabelText('الوظيفة');
    await user.clear(occupation);
    await user.type(occupation, 'مهندسة');
    await user.click(screen.getByRole('button', { name: 'حفظ التعديلات' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/patients/${patient.id}`));
    expect(db.patients.find((p) => p.id === patient.id)?.occupation).toBe('مهندسة');
  });

  it('refuses to overwrite a newer version and offers to load it', async () => {
    const patient = activePatient();
    const { user } = await renderAt(`/patients/${patient.id}/edit`);
    const occupation = await screen.findByLabelText('الوظيفة');
    // Another user saves first.
    const record = db.patients.find((p) => p.id === patient.id)!;
    record.rowVersion += 1;
    record.occupation = 'تعديل مستخدم آخر';
    await user.clear(occupation);
    await user.type(occupation, 'تعديلي');
    await user.click(screen.getByRole('button', { name: 'حفظ التعديلات' }));
    expect(await screen.findByText('تم تعديل الملف بواسطة مستخدم آخر')).toBeInTheDocument();
    expect(record.occupation).toBe('تعديل مستخدم آخر');
    await user.click(screen.getByRole('button', { name: 'عرض أحدث نسخة' }));
    await waitFor(() => expect(screen.getByLabelText('الوظيفة')).toHaveValue('تعديل مستخدم آخر'));
  });

  it('blocks a national ID that belongs to another patient', async () => {
    const [a, b] = db.patients.filter((p) => p.status === 'active' && p.nationalId);
    const { user } = await renderAt(`/patients/${a!.id}/edit`);
    const nid = await screen.findByLabelText(/الرقم القومي/);
    await user.clear(nid);
    await user.type(nid, b!.nationalId!);
    await user.click(screen.getByRole('button', { name: 'حفظ التعديلات' }));
    expect(await screen.findByTestId('duplicate-candidates')).toHaveTextContent(b!.mrn);
  });
});
