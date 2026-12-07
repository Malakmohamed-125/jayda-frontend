import { useTranslation } from 'react-i18next';
import type { ApiError } from './api-error';

/** Localized, safe title/detail for an ApiError. Raw server text is never displayed. */
export function useApiErrorMessage(error: ApiError): { title: string; detail: string } {
  const { t } = useTranslation();
  if (error.outcomeUnknown) {
    return { title: t('errors.uncertain.title'), detail: t('errors.uncertain.detail') };
  }
  const title = t(`errors.${error.kind}.title`);
  const detail = error.code ? t(`errors.codes.${error.code}`) : t(`errors.${error.kind}.detail`);
  return { title, detail };
}
