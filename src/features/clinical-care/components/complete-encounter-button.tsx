import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import type { Schemas } from '@/lib/api/schema';
import { completeEncounter } from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';
import { useClinicalCommand } from '../hooks/use-clinical-command';

/** Ends an outpatient consultation; the queue entry moves to "done" (ConsultationCompleted). */
export function CompleteEncounterButton({ encounter }: { encounter: Schemas['Encounter'] }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const command = useClinicalCommand({
    run: (_: null, key) => completeEncounter(encounter.id, encounter.rowVersion, key),
    invalidate: [clinicalKeys.encounters(), ['outpatient']],
    onDone: () => setOpen(false),
  });
  return (
    <>
      <Button onClick={() => setOpen(true)} data-testid="complete-encounter">
        <CheckCircle2 aria-hidden="true" />
        {t('clinical.encounter.complete')}
      </Button>
      {open ? (
        <Dialog open onOpenChange={(o) => !o && !command.isPending && setOpen(false)}>
          <DialogContent
            title={t('clinical.encounter.completeTitle')}
            description={t('clinical.encounter.completeDescription')}
          >
            <MutationOutcomeAlert
              outcome={command.outcome}
              onVerify={() => void command.verify()}
            />
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setOpen(false)} disabled={command.isPending}>
                {t('common.actions.close')}
              </Button>
              <Button
                onClick={() => void command.submit(null)}
                disabled={command.isPending || command.isBlocked}
              >
                {command.isPending ? t('common.states.saving') : t('clinical.encounter.complete')}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
