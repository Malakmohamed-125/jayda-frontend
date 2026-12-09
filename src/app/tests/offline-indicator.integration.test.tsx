import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { authStore } from '@/lib/auth/auth-store';
import { listDrafts, saveDraft } from '@/lib/offline/drafts';
import { renderWithApp, signInAs } from '@/test/render';
import { routes } from '../router/routes';

/** CC-91: the header tells the user what is still only on this tablet. */
const NURSE = 'u-nur-1';

async function keepDraft(userId = NURSE) {
  await saveDraft({
    id: `k-${userId}`,
    kind: 'vitals',
    userId,
    target: { encounterId: 'enc-x' },
    body: { pulse: 90 },
  });
}

describe('offline indicator', () => {
  it('is hidden when online with nothing unsent', async () => {
    await signInAs('nurse1');
    renderWithApp(null, { path: '/', routes });
    expect(await screen.findByRole('link', { name: 'نظرة عامة (اليوم)' })).toBeInTheDocument();
    expect(screen.queryByTestId('offline-indicator')).not.toBeInTheDocument();
  });

  it('lists only the signed-in user’s unsent drafts and removes one after confirmation', async () => {
    await keepDraft();
    await keepDraft('u-other');
    await signInAs('nurse1');
    const { user } = renderWithApp(null, { path: '/', routes });
    const indicator = await screen.findByTestId('offline-indicator');
    expect(indicator).toHaveTextContent('غير مرسلة: 1');
    await user.click(indicator);
    const list = await screen.findByTestId('offline-drafts');
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(within(list).getByText('علامات حيوية')).toBeInTheDocument();
    await user.click(within(list).getByRole('button', { name: 'حذف من الجهاز' }));
    await user.click(await screen.findByRole('button', { name: 'حذف من الجهاز' }));
    await waitFor(async () => expect(await listDrafts(NURSE)).toHaveLength(0));
    expect(await listDrafts('u-other')).toHaveLength(1);
  });

  it('warns before signing out with unsent drafts', async () => {
    await keepDraft();
    await signInAs('nurse1');
    const { user } = renderWithApp(null, { path: '/', routes });
    await screen.findByTestId('offline-indicator');
    await user.click(screen.getByTestId('sign-out'));
    expect(await screen.findByText('توجد بيانات غير مرسلة')).toBeInTheDocument();
    expect(authStore.getState().status).toBe('authenticated');
    await user.click(screen.getByRole('button', { name: 'خروج على أي حال' }));
    await waitFor(() => expect(authStore.getState().status).not.toBe('authenticated'));
    // The draft stays encrypted on the device for the same user's next sign-in.
    expect(await listDrafts(NURSE)).toHaveLength(1);
  });
});
