import { CloudOff, CloudUpload, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { useSession } from '@/lib/auth/auth-store';
import { formatDateTime } from '@/lib/dates/format';
import type { DraftSummary } from '@/lib/offline/drafts';
import { offlineActions, useOfflineDrafts, useOnlineStatus } from '@/lib/offline/offline-store';

/**
 * Header status for the approved offline capture: shows "offline" and the number of drafts
 * kept on this tablet that the server has NOT confirmed yet, and lets the user send or discard
 * them. Only the signed-in user's drafts are listed.
 */
export function OfflineIndicator() {
  const { t, i18n } = useTranslation();
  const online = useOnlineStatus();
  const userId = useSession()?.user.id ?? null;
  const drafts = useOfflineDrafts((s) => s.drafts);
  const syncing = useOfflineDrafts((s) => s.syncing);
  const [open, setOpen] = useState(false);
  const [discarding, setDiscarding] = useState<DraftSummary | null>(null);
  if (online && drafts.length === 0) return null;
  const review = drafts.filter((d) => d.status === 'needs_review').length;
  return (
    <>
      <Button
        variant={online ? 'soft' : 'secondary'}
        size="sm"
        onClick={() => setOpen(true)}
        data-testid="offline-indicator"
        aria-haspopup="dialog"
      >
        {online ? <CloudUpload aria-hidden="true" /> : <CloudOff aria-hidden="true" />}
        {online ? null : <span>{t('common.offline.offline')}</span>}
        {drafts.length > 0 ? (
          <span>{t('common.offline.unsentCount', { count: drafts.length })}</span>
        ) : null}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title={t('common.offline.title')}
          description={t('common.offline.description')}
        >
          {drafts.length === 0 ? (
            <p className="text-sm text-slate-600">{t('common.offline.empty')}</p>
          ) : (
            <ul className="divide-y divide-slate-200" data-testid="offline-drafts">
              {drafts.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <p className="font-semibold">{t(`common.offline.kinds.${d.kind}`)}</p>
                    <p className="text-xs text-slate-600">
                      {t('common.offline.takenAt', {
                        time: formatDateTime(d.createdAt, i18n.language),
                      })}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={d.status === 'needs_review' ? 'danger' : 'warning'}>
                      {t(`common.offline.status.${d.status}`)}
                    </Badge>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t('common.offline.discard')}
                      onClick={() => setDiscarding(d)}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {review > 0 ? (
            <p className="mt-3 text-sm text-red-700">{t('common.offline.reviewHint')}</p>
          ) : null}
          <div className="mt-4 flex justify-end">
            <Button
              onClick={() => {
                if (userId) void offlineActions.sync(userId);
              }}
              disabled={!online || syncing || drafts.every((d) => d.status !== 'pending')}
            >
              <RefreshCw aria-hidden="true" />
              {syncing ? t('common.offline.sending') : t('common.offline.sendNow')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={discarding !== null}
        onOpenChange={(next) => {
          if (!next) setDiscarding(null);
        }}
        title={t('common.offline.discardTitle')}
        description={t('common.offline.discardDescription')}
        confirmLabel={t('common.offline.discard')}
        cancelLabel={t('common.actions.cancel')}
        destructive
        onConfirm={() => {
          if (userId && discarding) void offlineActions.discard(userId, discarding.id);
          setDiscarding(null);
        }}
      />
    </>
  );
}
