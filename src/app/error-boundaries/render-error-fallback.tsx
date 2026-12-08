import { useTranslation } from 'react-i18next';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { Button } from '@/components/ui/button';

export function RenderErrorFallback() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-xl p-6">
      <InlineAlert
        tone="danger"
        title={t('common.renderError.title')}
        action={
          <Button variant="secondary" onClick={() => window.location.reload()}>
            {t('common.renderError.reload')}
          </Button>
        }
      >
        {t('common.renderError.description')}
      </InlineAlert>
    </div>
  );
}
