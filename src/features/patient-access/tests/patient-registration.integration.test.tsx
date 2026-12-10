import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { db } from '@/mocks/db';
import { scenarios } from '@/mocks/scenarios/scenarios';
import { server } from '@/mocks/server';
import { renderWithApp, signInAs } from '@/test/render';
import { patientKeys } from '../api/patient-query-keys';
import { patientAccessRoutes } from '../routes';

/**
 * Registration page wired end to end in jsdom: RHF + Zod + TanStack Query + typed client + MSW.
 * Synthetic data only.
 */
const NID = '29504120102248';
type User = ReturnType<typeof renderWithApp>['user'];

async function renderPage(username: 'reception1' | 'nurse1' = 'reception1') {
  await signInAs(username);
  return renderWithApp(null, {
    path: '/patients/new',
    routes: [{ path: '/', children: patientAccessRoutes }],
  });
}

async function fillMinimum(
  user: User,
  { name = 'سلمى عادل حسن', nid = NID, phone = '01011112222' } = {},
) {
  await user.type(await screen.findByLabelText(/الاسم بالعربية/), name);
  if (nid) await user.type(screen.getByLabelText(/الرقم القومي/), nid);
  await user.type(screen.getByLabelText(/رقم الموبايل/), phone);
  // Required since the 6 Dec change (CL-04).
  await user.type(screen.getByLabelText(/الاسم بالإنجليزية/), 'Salma Adel Hassan');
  await user.type(screen.getByLabelText(/البريد الإلكتروني/), 'salma@example.test');
}

const submit = (user: User) => user.click(screen.getByRole('button', { name: 'حفظ في الفهرس' }));

describe('patient registration (integration)', () => {
  it('keeps Save grey with a hint until the required fields are complete (CL-16)', async () => {
    const { user } = await renderPage();
    const save = await screen.findByRole('button', { name: 'حفظ في الفهرس' });
    expect(save).toHaveAttribute('data-ready', 'false');
    expect(save).toHaveAccessibleDescription(/أكمل الحقول المطلوبة/);
    await fillMinimum(user);
    await waitFor(() => expect(save).toHaveAttribute('data-ready', 'true'));
    expect(screen.queryByTestId('submit-hint')).not.toBeInTheDocument();
  });

  it('registers, caches the new patient and invalidates patient lists', async () => {
    const { user, queryClient } = await renderPage();
    const listKey = patientKeys.list({ q: 'x' });
    queryClient.setQueryData(listKey, { items: [], nextCursor: null, total: 0 });
    const before = db.patients.length;
    await fillMinimum(user);
    await user.click(screen.getByLabelText(/تحققت من هوية المريض/));
    await submit(user);

    const mrn = await screen.findByTestId('registered-mrn');
    expect(mrn.textContent).toMatch(/^J-\d{6}$/);
    expect(db.patients).toHaveLength(before + 1);
    const created = db.patients.at(-1)!;
    expect(created).toMatchObject({
      nationalId: NID,
      verificationStatus: 'verified',
      sex: 'female',
    });
    expect(queryClient.getQueryData(patientKeys.detail(created.id))).toMatchObject({
      id: created.id,
    });
    expect(queryClient.getQueryState(listKey)?.isInvalidated).toBe(true);
    expect(screen.getByRole('link', { name: 'حجز موعد عيادة' })).toHaveAttribute(
      'href',
      `/outpatient/book?patientId=${created.id}`,
    );
  });

  it('saves people related to the patient with their relationship and shows them after registration', async () => {
    const { user } = await renderPage();
    await fillMinimum(user);
    await user.click(screen.getByLabelText(/تحققت من هوية المريض/));
    const section = await screen.findByTestId('registration-related-persons');
    await user.click(within(section).getByRole('button', { name: 'إضافة شخص مرتبط' }));
    const row = within(section).getByTestId('related-person-0');
    const relation = within(row).getByLabelText(/صلة القرابة/);
    // The four relationships of the registration screen.
    expect(
      within(relation)
        .getAllByRole('option')
        .map((o) => o.getAttribute('value')),
    ).toEqual(['', 'spouse', 'guarantor', 'guardian', 'consent_signatory']);
    await user.selectOptions(relation, 'consent_signatory');
    await user.type(within(row).getByLabelText(/^الاسم/), 'عادل حسن محمود');
    await user.type(within(row).getByLabelText(/الرقم القومي/), NID);
    await user.type(within(row).getByLabelText(/الموبايل/), '0101111222');
    await submit(user);
    // The patient's own national ID and a short phone are refused on the row.
    expect(
      await within(row).findByText(/نفس الرقم القومي للمريض|الرقم القومي للمريض/),
    ).toBeInTheDocument();
    expect(within(row).getByText(/رقم الموبايل غير صحيح/)).toBeInTheDocument();
    await user.clear(within(row).getByLabelText(/الرقم القومي/));
    await user.type(within(row).getByLabelText(/الرقم القومي/), '28001010101015');
    await user.clear(within(row).getByLabelText(/الموبايل/));
    await user.type(within(row).getByLabelText(/الموبايل/), '01099998888');
    const before = db.relatedPersons.length;
    await submit(user);

    await screen.findByTestId('registered-mrn');
    const created = db.patients.at(-1)!;
    expect(db.relatedPersons).toHaveLength(before + 1);
    expect(db.relatedPersons.at(-1)).toMatchObject({
      patientId: created.id,
      relation: 'consent_signatory',
      fullName: 'عادل حسن محمود',
      nationalId: '28001010101015',
      phone: '01099998888',
      isConsentSignatory: true,
    });
    const saved = await screen.findByTestId('registered-related-persons');
    await within(saved).findByText(/عادل حسن محمود/);
    expect(saved).toHaveTextContent('مفوض بالتوقيع على الإقرارات');
    expect(saved).toHaveTextContent('01099998888');
  });

  it('requires an explicit "different person" confirmation for warning duplicates and records the override', async () => {
    // Same name and phone as an existing patient, but a different national ID: a warning, not a block.
    const existing = db.patients.find(
      (p) => p.status === 'active' && p.sex === 'female' && p.nationalId !== NID,
    )!;
    const { user } = await renderPage();
    await fillMinimum(user, { name: existing.fullNameAr, phone: existing.phone });

    expect(await screen.findByTestId('duplicate-candidates')).toHaveTextContent(existing.mrn);
    // The warning is at the top of the page, above the first field (Malak, 10 Dec).
    expect(
      screen
        .getByTestId('duplicate-candidates')
        .compareDocumentPosition(screen.getByLabelText(/الاسم بالعربية/)) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    await submit(user);
    expect(await screen.findByText('يجب تأكيد أن المريض شخص مختلف قبل الحفظ')).toBeInTheDocument();
    expect(db.duplicateOverrides).toHaveLength(0);

    await user.click(screen.getByLabelText(/أؤكد أن هذا شخص مختلف/));
    await submit(user);
    await screen.findByTestId('registered-mrn');
    expect(db.duplicateOverrides.at(-1)?.candidateIds).toContain(existing.id);
  });

  it('requires a passport number of exactly 9 characters and saves the document photo (CL-05)', async () => {
    const { user } = await renderPage();
    await fillMinimum(user);
    await user.click(screen.getByLabelText(/تحققت من هوية المريض/));
    await user.click(screen.getByRole('button', { name: 'إضافة رقم' }));
    await user.selectOptions(screen.getByLabelText('نوع الرقم'), 'PASSPORT');
    const value = screen.getByLabelText('الرقم');
    expect(value).toHaveAttribute('maxLength', '9');
    expect(value).toHaveAccessibleDescription(/9 حروف أو أرقام بالضبط/);

    await user.type(value, 'A1234567');
    await submit(user);
    await waitFor(() =>
      expect(value).toHaveAccessibleDescription(/رقم جواز السفر 9 حروف أو أرقام بالضبط/),
    );
    expect(screen.queryByTestId('registered-mrn')).not.toBeInTheDocument();

    // Both ways in: the camera button and the photo library button open their own file input.
    expect(screen.getByTestId('identifier-photo-0-camera')).toHaveAttribute(
      'capture',
      'environment',
    );
    expect(screen.getByRole('button', { name: 'التقاط صورة' })).toBeInTheDocument();
    const photo = new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], 'passport.png', {
      type: 'image/png',
    });
    await user.upload(screen.getByTestId('identifier-photo-0-library'), photo);
    expect(await screen.findByAltText('صورة مستند الرقم 1')).toHaveAttribute(
      'src',
      expect.stringMatching(/^data:image\/png;base64,/),
    );

    await user.type(value, '8');
    await submit(user);
    await screen.findByTestId('registered-mrn');
    const [saved] = db.patients.at(-1)?.identifiers ?? [];
    expect(saved).toMatchObject({ system: 'PASSPORT', value: 'A12345678' });
    expect(saved?.documentImage).toMatch(/^data:image\/png;base64,/);
  });

  it('rejects a file that is not a picture (a picker that ignores accept="image/*")', async () => {
    const { user } = await renderPage();
    await user.click(await screen.findByRole('button', { name: 'إضافة رقم' }));
    const text = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(screen.getByTestId('identifier-photo-0-library'), {
      target: { files: [text] },
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('الملف المختار ليس صورة');
    expect(screen.queryByAltText('صورة مستند الرقم 1')).not.toBeInTheDocument();
  });

  it('maps server validation errors onto the fields and keeps the entered values', async () => {
    server.use(
      http.post('*/api/v1/patients', () =>
        HttpResponse.json(
          {
            type: 'about:blank',
            title: 'Invalid',
            status: 400,
            code: 'VALIDATION_FAILED',
            errors: [{ field: 'phone', code: 'not_unique' }],
          },
          { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );
    const { user } = await renderPage();
    await fillMinimum(user);
    await submit(user);
    const phone = screen.getByLabelText(/رقم الموبايل/);
    await waitFor(() => expect(phone).toHaveAccessibleDescription(/القيمة مستخدمة لمريض آخر/));
    expect(phone).toHaveValue('01011112222');
    expect(screen.getByLabelText(/الاسم بالعربية/)).toHaveValue('سلمى عادل حسن');
  });

  it('shows a safe server-error message without technical details and allows a retry', async () => {
    const { user } = await renderPage();
    await fillMinimum(user);
    scenarios.failNext({ kind: 'server', method: 'POST', path: '/v1/patients' });
    await submit(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('خطأ في الخادم');
    expect(screen.queryByText(/stack|exception/i)).not.toBeInTheDocument();
    await submit(user);
    await screen.findByTestId('registered-mrn');
  });

  it('reports a 403 from the server even when the UI allowed the action', async () => {
    const { user } = await renderPage();
    await fillMinimum(user);
    scenarios.failNext({ kind: 'forbidden', method: 'POST', path: '/v1/patients' });
    const before = db.patients.length;
    await submit(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('غير مصرح');
    expect(db.patients).toHaveLength(before);
  });

  it('shows the forbidden state to a user without the registration permission', async () => {
    await renderPage('nurse1');
    expect(await screen.findByText('ليست لديك صلاحية', { exact: false })).toBeInTheDocument();
    expect(screen.queryByLabelText(/الاسم بالعربية/)).not.toBeInTheDocument();
  });

  it('treats a dropped connection after commit as uncertain and recovers by verification, not resubmission', async () => {
    const { user } = await renderPage();
    await fillMinimum(user);
    scenarios.failNext({ kind: 'network_after_commit', method: 'POST', path: '/v1/patients' });
    const before = db.patients.length;
    await submit(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('نتيجة العملية غير مؤكدة');
    expect(screen.getByRole('button', { name: 'حفظ في الفهرس' })).toBeDisabled();
    expect(db.patients).toHaveLength(before + 1); // the server did commit

    await user.click(screen.getByTestId('verify-outcome'));
    await screen.findByTestId('registered-mrn');
    expect(db.patients).toHaveLength(before + 1); // no duplicate record
  });

  it('allows a safe resubmission when verification shows the request never reached the server', async () => {
    const { user } = await renderPage();
    await fillMinimum(user);
    scenarios.failNext({ kind: 'network_before_commit', method: 'POST', path: '/v1/patients' });
    const before = db.patients.length;
    await submit(user);
    await user.click(await screen.findByTestId('verify-outcome'));
    expect(await screen.findByText(/لم يُنفذ الطلب/)).toBeInTheDocument();
    await submit(user);
    await screen.findByTestId('registered-mrn');
    expect(db.patients).toHaveLength(before + 1);
  });
});
