import { Stethoscope } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { Button } from '@/components/ui/button';
import { usePermission } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { startEncounter } from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';
import { useClinicalCommand } from '../hooks/use-clinical-command';

/**
 * Opens (or re-opens) the clinical encounter for a queue entry and goes to it. The server
 * returns the existing encounter when one is already open, so repeating is safe.
 */
export function OpenConsultationButton({ queueEntryId }: { queueEntryId: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canManage = usePermission(PERMISSIONS.encounterManage);
  const command = useClinicalCommand({
    run: (_: null, key) => startEncounter(queueEntryId, key),
    invalidate: [clinicalKeys.encounters(), ['outpatient']],
    onDone: (data) => {
      const id =
        typeof data === 'string' ? data : data && typeof data === 'object' ? data.id : null;
      if (id) void navigate(`/clinical/encounters/${id}`);
    },
  });
  if (!canManage) return null;
  return (
    <div className="space-y-2">
      <Button
        onClick={() => void command.submit(null)}
        disabled={command.isPending || command.isBlocked}
        data-testid="open-consultation"
      >
        <Stethoscope aria-hidden="true" />
        {command.isPending ? t('common.states.saving') : t('clinical.encounter.openConsultation')}
      </Button>
      <MutationOutcomeAlert outcome={command.outcome} onVerify={() => void command.verify()} />
    </div>
  );
}
