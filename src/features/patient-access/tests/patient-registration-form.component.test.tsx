import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { scenarios } from '@/mocks/scenarios/scenarios';
import { renderWithApp, signInAs } from '@/test/render';
import { PatientRegistrationForm } from '../components/patient-registration-form';

const NID = '29504120102248'; // synthetic: 1995-04-12, female, Cairo

async function setup() {
  await signInAs('reception1');
  const onRegistered = vi.fn();
  const view = renderWithApp(<PatientRegistrationForm onRegistered={onRegistered} />);
  return { ...view, onRegistered };
}

const submitButton = () => screen.getByRole('button', { name: 'حفظ في الفهرس' });

describe('PatientRegistrationForm', () => {
  it('labels every required field and marks it as required', async () => {
    await setup();
    for (const label of [
      /الاسم بالعربية/,
      /الاسم بالإنجليزية/,
      /الرقم القومي/,
      /تاريخ الميلاد/,
      /^النوع/,
      /^الجنسية/,
      /رقم الموبايل/,
      /البريد الإلكتروني/,
    ]) {
      expect(screen.getByLabelText(label)).toBeRequired();
    }
    expect(screen.getByLabelText(/^الديانة/)).not.toBeRequired();
  });

  it('shows required errors on submit and links them to the inputs', async () => {
    const { user, onRegistered } = await setup();
    await user.click(submitButton());
    const name = screen.getByLabelText(/الاسم بالعربية/);
    await waitFor(() => expect(name).toHaveAttribute('aria-invalid', 'true'));
    expect(name).toHaveAccessibleDescription(/هذا الحقل مطلوب/);
    expect(screen.getByLabelText(/رقم الموبايل/)).toHaveAttribute('aria-invalid', 'true');
    expect(onRegistered).not.toHaveBeenCalled();
  });

  it('derives birth date, sex and governorate from a valid national ID', async () => {
    const { user } = await setup();
    await user.type(screen.getByLabelText(/الرقم القومي/), NID);
    await waitFor(() => expect(screen.getByLabelText(/تاريخ الميلاد/)).toHaveValue('1995-04-12'));
    expect(screen.getByLabelText(/^النوع/)).toHaveValue('female');
    expect(screen.getByLabelText(/المحافظة/)).toHaveValue('01');
    expect(screen.getByText(/تم الاستخراج من الرقم القومي/)).toBeInTheDocument();
  });

  it('adds and removes additional identifiers', async () => {
    const { user } = await setup();
    await user.click(screen.getByRole('button', { name: 'إضافة رقم' }));
    expect(screen.getByLabelText('نوع الرقم')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'حذف الرقم 1' }));
    expect(screen.queryByLabelText('نوع الرقم')).not.toBeInTheDocument();
  });

  it('disables the submit button while saving and reports the new patient', async () => {
    const { user, onRegistered } = await setup();
    await user.type(screen.getByLabelText(/الاسم بالعربية/), 'سلمى عادل حسن');
    await user.type(screen.getByLabelText(/الرقم القومي/), NID);
    await user.type(screen.getByLabelText(/رقم الموبايل/), '01011112222');
    await user.type(screen.getByLabelText(/الاسم بالإنجليزية/), 'Salma Adel Hassan');
    await user.type(screen.getByLabelText(/البريد الإلكتروني/), 'salma@example.test');
    scenarios.setLatency(150); // make the in-flight state observable
    await user.click(submitButton());
    await waitFor(() => expect(screen.getByRole('button', { name: /جارٍ الحفظ/ })).toBeDisabled());
    await waitFor(() => expect(onRegistered).toHaveBeenCalledTimes(1));
    expect(onRegistered.mock.calls[0]?.[0]).toMatchObject({
      fullNameAr: 'سلمى عادل حسن',
      mrn: expect.stringMatching(/^J-\d{6}$/) as unknown,
      verificationStatus: 'unverified',
    });
  });
});
