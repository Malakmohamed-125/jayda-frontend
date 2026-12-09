import { ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import type { CriticalOutcome } from '@/lib/query/use-critical-mutation';
import { ErrorState } from './error-state';
import { InlineAlert } from './inline-alert';

/**
 * Shows the result of a critical write: definite rejection, or an UNKNOWN outcome that must be
 * verified before the user may resend (ARCH 22, CHK 12). Validation/duplicate errors are shown
 * by the form itself and can be excluded with `hideKinds`.
 */
export function MutationOutcomeAlert({
  outcome,
  onVerify,
  hideKinds = [],
  uncertainAction,
}: {
  outcome: CriticalOutcome;
  onVerify: () => void;
  hideKinds?: string[];
  /** Extra choice while the outcome is unknown, e.g. keeping an approved offline draft. */
  uncertainAction?: ReactNode;
}) {
  const { t } = useTranslation();
  switch (outcome.state) {
    case 'uncertain':
    case 'verify_failed':
      return (
        <InlineAlert
          tone="warning"
          title={t('errors.uncertain.title')}
          action={
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={onVerify} data-testid="verify-outcome">
                <ShieldCheck aria-hidden="true" />
                {t('common.actions.verifyOutcome')}
              </Button>
              {uncertainAction}
            </div>
          }
        >
          <p>{t('errors.uncertain.detail')}</p>
          {outcome.state === 'verify_failed' ? (
            <p className="mt-1">{t('errors.uncertain.verifyFailed')}</p>
          ) : null}
        </InlineAlert>
      );
    case 'verifying':
      return <InlineAlert tone="info" title={t('common.states.loading')} />;
    case 'verified_not_applied':
      return <InlineAlert tone="info" title={t('errors.uncertain.verifiedNotApplied')} />;
    case 'rejected':
      return hideKinds.includes(outcome.error.kind) ? null : <ErrorState error={outcome.error} />;
    default:
      return null;
  }
}
