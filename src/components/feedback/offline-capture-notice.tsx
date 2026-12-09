import { CloudUpload } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { InlineAlert } from './inline-alert';

/**
 * Status of an approved offline capture (O-01): offline now, kept on the device (NOT saved),
 * or the device could not keep it. Never presented as a success.
 */
export function OfflineCaptureNotice({
  online,
  kept,
  keepError,
}: {
  online: boolean;
  kept: boolean;
  keepError?: boolean;
}) {
  const { t } = useTranslation();
  if (keepError) return <InlineAlert tone="danger" title={t('common.offline.keepFailed')} />;
  if (kept)
    return (
      <div data-testid="offline-kept">
        <InlineAlert tone="warning" title={t('common.offline.keptTitle')}>
          <p>{t('common.offline.keptDetail')}</p>
        </InlineAlert>
      </div>
    );
  if (!online)
    return (
      <div data-testid="offline-capture-notice">
        <InlineAlert tone="warning" title={t('common.offline.captureTitle')}>
          <p>{t('common.offline.captureDetail')}</p>
        </InlineAlert>
      </div>
    );
  return null;
}

/** Offered while a sent request's outcome is unknown: keep it on the device and send later. */
export function KeepOnDeviceButton({ onKeep }: { onKeep: () => void }) {
  const { t } = useTranslation();
  return (
    <Button variant="secondary" onClick={onKeep} data-testid="keep-on-device">
      <CloudUpload aria-hidden="true" />
      {t('common.offline.keepOnDevice')}
    </Button>
  );
}
