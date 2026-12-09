import { useTranslation } from 'react-i18next';
import { InlineAlert } from '@/components/feedback/inline-alert';
import type { EligibilityResult } from '../utils/clinic-eligibility';

/**
 * Explains why the chosen clinic cannot take this patient (CL-07, CL-17). Shown instead of the
 * doctor list and the free slots, so staff see only the reason and pick another clinic.
 */
export function ClinicEligibilityNotice({ result }: { result: EligibilityResult }) {
  const { t } = useTranslation();
  if (result.ok) return null;
  const title =
    result.reason === 'sex'
      ? t(`outpatient.eligibility.sex_${result.requiredSex}`)
      : t('outpatient.eligibility.age', { max: result.maxAgeYears, age: result.ageYears });
  return (
    <div data-testid="clinic-not-eligible">
      <InlineAlert tone="warning" title={title}>
        <p>{t('outpatient.eligibility.chooseAnother')}</p>
      </InlineAlert>
    </div>
  );
}
