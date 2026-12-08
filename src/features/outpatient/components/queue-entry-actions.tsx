import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { Button } from '@/components/ui/button';
import { useQueueTransition } from '../hooks/use-outpatient-mutations';
import type { QueueEntry, QueueState } from '../types/outpatient.types';
import { patientName, QUEUE_NEXT } from '../utils/display';

/**
 * Valid next steps for one queue entry (A-06). Each move is an idempotent command; a lost
 * response must be verified before trying again.
 */
export function QueueEntryActions({ entry, only }: { entry: QueueEntry; only?: QueueState[] }) {
  const { t, i18n } = useTranslation();
  const name = patientName(entry, i18n.language);
  const transition = useQueueTransition(entry, (updated) => {
    toast.success(
      t('outpatient.queue.moved', { name, state: t(`outpatient.queue.states.${updated.state}`) }),
    );
  });
  const next = QUEUE_NEXT[entry.state].filter((s) => !only || only.includes(s));
  if (next.length === 0 && transition.outcome.state === 'idle') return null;
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap justify-end gap-1">
        {next.map((to) => (
          <Button
            key={to}
            size="sm"
            variant={to === 'left' || to === 'waiting' ? 'ghost' : 'primary'}
            disabled={transition.isPending || transition.isBlocked}
            aria-label={t('outpatient.queue.actionFor', {
              action: t(`outpatient.queue.actions.${to}`),
              name,
            })}
            onClick={() => void transition.submit(to)}
          >
            {t(`outpatient.queue.actions.${to}`)}
          </Button>
        ))}
      </div>
      <MutationOutcomeAlert
        outcome={transition.outcome}
        onVerify={() => void transition.verify()}
      />
    </div>
  );
}
