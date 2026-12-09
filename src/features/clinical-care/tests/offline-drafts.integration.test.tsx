import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { patientAccessRoutes } from '@/features/patient-access/routes';
import { listDrafts } from '@/lib/offline/drafts';
import { offlineActions } from '@/lib/offline/offline-store';
import { db } from '@/mocks/db';
import { scenarios } from '@/mocks/scenarios/scenarios';
import { renderWithApp, signInAs } from '@/test/render';
import { registerClinicalDraftSenders } from '../public';
import { clinicalRoutes } from '../routes';

/** CC-91: approved offline capture of vital signs on a ward tablet (O-01..O-05). */
const NURSE = 'u-nur-1';

function setOnline(online: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => online });
  window.dispatchEvent(new Event(online ? 'online' : 'offline'));
}

async function renderVitals() {
  await signInAs('nurse1');
  const e = db.clinical.encounters.find((x) => x.encounterType === 'inpatient')!;
  const ui = await act(() =>
    renderWithApp(null, {
      path: `/clinical/encounters/${e.id}?tab=vitals`,
      routes: [{ path: '/', children: [...patientAccessRoutes, ...clinicalRoutes] }],
    }),
  );
  const form = await screen.findByTestId('vitals-form');
  return { ui, form, encounter: e };
}

const vitalsWithPulse = (encounterId: string, pulse: number) =>
  db.clinical.vitals.filter((v) => v.encounterId === encounterId && v.pulse === pulse);

afterEach(() => setOnline(true));

describe('offline vital signs', () => {
  it('keeps a reading on the device while offline, then sends it once when back online', async () => {
    registerClinicalDraftSenders();
    const { ui, form, encounter } = await renderVitals();
    act(() => setOnline(false));
    expect(await within(form).findByTestId('offline-capture-notice')).toBeInTheDocument();
    await ui.user.type(within(form).getByRole('textbox', { name: /النبض/ }), '97');
    await ui.user.click(within(form).getByRole('button', { name: 'حفظ القياس' }));

    expect(await within(form).findByTestId('offline-kept')).toHaveTextContent(
      'حُفظت على الجهاز ولم تُرسل بعد',
    );
    expect(within(form).getByRole('textbox', { name: /النبض/ })).toHaveValue('');
    expect(vitalsWithPulse(encounter.id, 97)).toHaveLength(0);
    const drafts = await listDrafts(NURSE);
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({ kind: 'vitals', status: 'pending' });

    act(() => setOnline(true));
    await act(() => offlineActions.sync(NURSE));
    expect(vitalsWithPulse(encounter.id, 97)).toHaveLength(1);
    expect(await listDrafts(NURSE)).toHaveLength(0);
  });

  it('a reading whose response was lost can be kept and replayed without a duplicate', async () => {
    registerClinicalDraftSenders();
    const { ui, form, encounter } = await renderVitals();
    scenarios.failNext({ kind: 'network_after_commit', method: 'POST', path: '/vitals' });
    await ui.user.type(within(form).getByRole('textbox', { name: /النبض/ }), '96');
    await ui.user.click(within(form).getByRole('button', { name: 'حفظ القياس' }));

    await ui.user.click(await within(form).findByTestId('keep-on-device'));
    expect(await within(form).findByTestId('offline-kept')).toBeInTheDocument();
    // The server had applied it before the response was lost.
    expect(vitalsWithPulse(encounter.id, 96)).toHaveLength(1);

    await act(() => offlineActions.sync(NURSE));
    await waitFor(async () => expect(await listDrafts(NURSE)).toHaveLength(0));
    expect(vitalsWithPulse(encounter.id, 96)).toHaveLength(1);
  });

  it('a draft another user kept on the same tablet is neither listed nor sent', async () => {
    registerClinicalDraftSenders();
    const { ui, form } = await renderVitals();
    act(() => setOnline(false));
    await ui.user.type(within(form).getByRole('textbox', { name: /النبض/ }), '95');
    await ui.user.click(within(form).getByRole('button', { name: 'حفظ القياس' }));
    await within(form).findByTestId('offline-kept');
    act(() => setOnline(true));
    expect(await listDrafts('u-someone-else')).toHaveLength(0);
    expect(await offlineActions.sync('u-someone-else')).toEqual({
      sent: 0,
      needsReview: 0,
      stillPending: 0,
    });
    expect(await listDrafts(NURSE)).toHaveLength(1);
  });
});
