import { FlaskConical } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Visible reminder that a clinical rule or threshold is a PROVISIONAL assumption (C-xx). */
export function ProvisionalNote({ assumption }: { assumption: string }) {
  const { t } = useTranslation();
  return (
    <p
      className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-xs text-amber-900"
      data-testid="provisional-note"
    >
      <FlaskConical className="size-3.5" aria-hidden="true" />
      {t('clinical.provisional', { id: assumption })}
    </p>
  );
}
