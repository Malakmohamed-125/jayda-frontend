import { Baby } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { Button } from '@/components/ui/button';
import { Can } from '@/lib/auth/can';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { registerNewborn } from '../api/patients.api';
import { usePatientCommand } from '../hooks/use-patient-links';

/**
 * Registers a newborn from the delivery record (Module 1 owns identity): creates the patient,
 * adds the mother as guardian and links both ways. Shown on the clinical newborn row.
 */
export function RegisterNewbornButton({
  deliveryId,
  newbornId,
  newbornPatientId,
}: {
  deliveryId: string;
  newbornId: string;
  newbornPatientId: string | null;
}) {
  const { t } = useTranslation();
  const command = usePatientCommand({
    run: (_: null, key) => registerNewborn({ deliveryId, newbornId }, key),
  });
  if (newbornPatientId) {
    return (
      <Button asChild size="sm" variant="link" className="px-0">
        <Link to={`/patients/${newbornPatientId}`}>{t('patients.newborn.open')}</Link>
      </Button>
    );
  }
  return (
    <Can permission={PERMISSIONS.newbornRegister}>
      <div className="space-y-1">
        <MutationOutcomeAlert outcome={command.outcome} onVerify={() => void command.verify()} />
        <Button
          size="sm"
          variant="secondary"
          disabled={command.isPending || command.isBlocked}
          onClick={() => void command.submit(null)}
          data-testid="register-newborn"
        >
          <Baby aria-hidden="true" />
          {command.isPending ? t('common.states.saving') : t('patients.newborn.register')}
        </Button>
      </div>
    </Can>
  );
}
