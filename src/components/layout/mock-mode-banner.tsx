import { FlaskConical } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Always visible in mock mode (CHK 06: clear MOCK / DEMO indicator). */
export function MockModeBanner() {
  const { t } = useTranslation();
  return (
    <div
      role="note"
      data-testid="mock-mode-banner"
      className="flex items-center justify-center gap-2 bg-amber-400 px-3 py-1.5 text-center text-xs font-bold text-amber-950"
    >
      <FlaskConical className="size-4 shrink-0" aria-hidden="true" />
      <span>{t('common.mockBanner')}</span>
    </div>
  );
}
