import { Languages } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  const next = i18n.language === 'ar' ? 'en' : 'ar';
  return (
    <Button
      variant="secondary"
      size="sm"
      lang={next}
      onClick={() => void i18n.changeLanguage(next)}
      data-testid="language-switcher"
    >
      <Languages aria-hidden="true" />
      {t('common.actions.switchLanguage')}
    </Button>
  );
}
