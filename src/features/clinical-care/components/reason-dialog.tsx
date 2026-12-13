import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { FormField } from '@/components/forms/form-field';
import { SubmitButton } from '@/components/forms/submit-readiness';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import type { CriticalOutcome, SubmitResult } from '@/lib/query/use-critical-mutation';

/**
 * A documented-reason confirmation (stop, cancel, entered in error, reverse, override).
 * The reason is required (at least 3 characters) and is stored with the record.
 */
export function ReasonDialog({
  title,
  description,
  label,
  submitLabel,
  destructive = false,
  details,
  command,
  onClose,
}: {
  title: string;
  description?: string;
  /** Shown above the reason, e.g. the warnings being overridden. */
  details?: ReactNode;
  label: string;
  submitLabel: string;
  destructive?: boolean;
  command: {
    submit: (reason: string) => Promise<SubmitResult<unknown>>;
    verify: () => Promise<void>;
    outcome: CriticalOutcome;
    isPending: boolean;
    isBlocked: boolean;
  };
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState(false);
  return (
    <Dialog open onOpenChange={(open) => !open && !command.isPending && onClose()}>
      <DialogContent title={title} description={description}>
        <form
          className="space-y-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (reason.trim().length < 3) {
              setError(true);
              return;
            }
            void command.submit(reason.trim()).then((r) => {
              if (r.status === 'confirmed') onClose();
            });
          }}
        >
          {details}
          <FormField
            label={label}
            required
            error={error ? t('clinical.common.reasonRequired') : undefined}
          >
            <Textarea
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setError(false);
              }}
              rows={3}
              maxLength={500}
            />
          </FormField>
          <MutationOutcomeAlert outcome={command.outcome} onVerify={() => void command.verify()} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose} disabled={command.isPending}>
              {t('common.actions.close')}
            </Button>
            <SubmitButton
              ready={reason.trim().length >= 3}
              missing={reason.trim().length >= 3 ? 0 : 1}
              variant={destructive ? 'danger' : 'primary'}
              pending={command.isPending}
              pendingLabel={t('common.states.saving')}
              disabled={command.isPending || command.isBlocked}
            >
              {submitLabel}
            </SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
