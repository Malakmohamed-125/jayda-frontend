import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { EmptyState } from '@/components/feedback/empty-state';
import { Button } from '@/components/ui/button';

export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <EmptyState
      title={t('common.notFound.title')}
      description={t('common.notFound.description')}
      action={
        <Button asChild variant="secondary">
          <Link to="/">{t('common.nav.home')}</Link>
        </Button>
      }
    />
  );
}
