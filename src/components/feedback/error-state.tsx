import { RotateCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { toApiError } from '@/lib/api/api-error';
import { useApiErrorMessage } from '@/lib/api/use-api-error-message';
import { InlineAlert } from './inline-alert';

/** Safe, localized error display for failed reads. Never shows stack traces or raw server text. */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useTranslation();
  const apiError = toApiError(error);
  const message = useApiErrorMessage(apiError);
  return (
    <InlineAlert
      tone="danger"
      title={message.title}
      action={
        onRetry && apiError.retryable ? (
          <Button variant="secondary" size="sm" onClick={onRetry}>
            <RotateCw aria-hidden="true" />
            {t('common.actions.retry')}
          </Button>
        ) : null
      }
    >
      <p>{message.detail}</p>
      {apiError.requestId ? (
        <p className="mt-1 text-xs text-slate-500">
          {t('errors.requestId')}: <bdi className="font-mono">{apiError.requestId}</bdi>
        </p>
      ) : null}
    </InlineAlert>
  );
}
