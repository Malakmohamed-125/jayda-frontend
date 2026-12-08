import { ShieldX } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function ForbiddenState() {
  const { t } = useTranslation();
  return (
    <div role="alert" className="flex flex-col items-center gap-2 px-4 py-12 text-center">
      <ShieldX className="text-danger size-10" aria-hidden="true" />
      <h1 className="text-lg font-bold">{t('common.forbidden.title')}</h1>
      <p className="max-w-md text-sm text-slate-600">{t('common.forbidden.description')}</p>
    </div>
  );
}
