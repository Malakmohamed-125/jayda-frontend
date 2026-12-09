import { Link2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { FormField } from '@/components/forms/form-field';
import { SubmitButton } from '@/components/forms/submit-readiness';
import { Ltr } from '@/components/patient/bidi-text';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/table';
import type { Schemas } from '@/lib/api/schema';
import { Can } from '@/lib/auth/can';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatDateTime } from '@/lib/dates/format';
import { createCouple, endCouple } from '../api/patients.api';
import { usePatientCommand, usePatientCouples } from '../hooks/use-patient-links';
import type { Patient } from '../types/patient.types';
import { validationMessage } from '../utils/validation-message';
import { PatientPicker } from './patient-picker';

/** Wife-husband couple record for IVF and delivery (J-05: one active couple per patient). */
export function CouplesTab({ patient, editable }: { patient: Patient; editable: boolean }) {
  const { t, i18n } = useTranslation();
  const query = usePatientCouples(patient.id);
  const [adding, setAdding] = useState(false);
  const [ending, setEnding] = useState<Schemas['Couple'] | null>(null);
  const hasActive = (query.data ?? []).some((c) => c.status === 'active');
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">{t('patients.couples.hint')}</p>
      {editable && !hasActive ? (
        <Can permission={PERMISSIONS.coupleWrite}>
          <Button size="sm" onClick={() => setAdding(true)} data-testid="add-couple">
            <Link2 aria-hidden="true" />
            {t('patients.couples.add')}
          </Button>
        </Can>
      ) : null}
      {query.isPending ? (
        <Skeleton className="h-16" />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.length === 0 ? (
        <EmptyState title={t('patients.couples.empty')} />
      ) : (
        <Table scrollLabel={t('patients.couples.title')} data-testid="couples-table">
          <THead>
            <Tr>
              <Th>{t('patients.couples.wife')}</Th>
              <Th>{t('patients.couples.husband')}</Th>
              <Th>{t('patients.couples.linkedAt')}</Th>
              <Th>{t('patients.couples.status')}</Th>
              <Th>
                <span className="sr-only">{t('patients.couples.end')}</span>
              </Th>
            </Tr>
          </THead>
          <TBody>
            {query.data.map((c) => (
              <Tr key={c.id}>
                <Td>
                  <Link className="text-sky-800 underline" to={`/patients/${c.wifePatientId}`}>
                    {c.wifeNameAr}
                  </Link>{' '}
                  <Ltr className="text-xs text-slate-500">{c.wifeMrn}</Ltr>
                </Td>
                <Td>
                  <Link className="text-sky-800 underline" to={`/patients/${c.husbandPatientId}`}>
                    {c.husbandNameAr}
                  </Link>{' '}
                  <Ltr className="text-xs text-slate-500">{c.husbandMrn}</Ltr>
                </Td>
                <Td>{formatDateTime(c.linkedAt, i18n.language)}</Td>
                <Td>
                  <Badge tone={c.status === 'active' ? 'success' : 'neutral'}>
                    {t(`patients.couples.${c.status}`)}
                  </Badge>
                  {c.endReason ? (
                    <span className="block text-xs text-slate-500">{c.endReason}</span>
                  ) : null}
                </Td>
                <Td>
                  {c.status === 'active' ? (
                    <Can permission={PERMISSIONS.coupleWrite}>
                      <Button size="sm" variant="ghost" onClick={() => setEnding(c)}>
                        {t('patients.couples.end')}
                      </Button>
                    </Can>
                  ) : null}
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      )}
      {adding ? <AddCoupleDialog patient={patient} onClose={() => setAdding(false)} /> : null}
      {ending ? <EndCoupleDialog couple={ending} onClose={() => setEnding(null)} /> : null}
    </div>
  );
}

function AddCoupleDialog({ patient, onClose }: { patient: Patient; onClose: () => void }) {
  const { t } = useTranslation();
  const [partnerId, setPartner] = useState<string | null>(null);
  const [error, setError] = useState<string | undefined>();
  const command = usePatientCommand({
    run: (body: Schemas['CoupleInput'], key) => createCouple(body, key),
    onDone: onClose,
  });
  return (
    <Dialog open onOpenChange={(o) => !o && !command.isPending && onClose()}>
      <DialogContent title={t('patients.couples.add')} className="max-w-2xl">
        <form
          noValidate
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!partnerId) {
              setError('required');
              return;
            }
            const wife = patient.sex === 'female' ? patient.id : partnerId;
            const husband = patient.sex === 'female' ? partnerId : patient.id;
            void command.submit({ wifePatientId: wife, husbandPatientId: husband });
          }}
        >
          <PatientPicker
            patientId={partnerId}
            onChange={setPartner}
            labels={{
              label: t('patients.couples.partner'),
              placeholder: t('patients.couples.partnerPlaceholder'),
              noResults: t('patients.couples.noResults'),
              change: t('patients.couples.change'),
              notActive: t('patients.couples.notActive'),
            }}
          />
          {error ? <p className="text-xs text-red-700">{validationMessage(t, error)}</p> : null}
          <MutationOutcomeAlert outcome={command.outcome} onVerify={() => void command.verify()} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose} disabled={command.isPending}>
              {t('common.actions.close')}
            </Button>
            <SubmitButton
              ready={partnerId !== null}
              missing={partnerId !== null ? 0 : 1}
              pending={command.isPending}
              pendingLabel={t('common.states.saving')}
              disabled={command.isPending || command.isBlocked}
              data-testid="confirm-couple"
            >
              {t('patients.couples.save')}
            </SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EndCoupleDialog({ couple, onClose }: { couple: Schemas['Couple']; onClose: () => void }) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | undefined>();
  const command = usePatientCommand({
    run: (body: Schemas['CoupleEndInput'], key) => endCouple(couple.id, body, key),
    onDone: onClose,
  });
  return (
    <Dialog open onOpenChange={(o) => !o && !command.isPending && onClose()}>
      <DialogContent title={t('patients.couples.endTitle')}>
        <form
          noValidate
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (reason.trim().length < 3) {
              setError('required');
              return;
            }
            void command.submit({ reason: reason.trim(), rowVersion: couple.rowVersion });
          }}
        >
          <FormField
            label={t('patients.couples.endReason')}
            required
            error={validationMessage(t, error)}
          >
            <Input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
          </FormField>
          <MutationOutcomeAlert outcome={command.outcome} onVerify={() => void command.verify()} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose} disabled={command.isPending}>
              {t('common.actions.close')}
            </Button>
            <SubmitButton
              ready={reason.trim().length >= 3}
              missing={reason.trim().length >= 3 ? 0 : 1}
              variant="danger"
              pending={command.isPending}
              disabled={command.isPending || command.isBlocked}
            >
              {t('patients.couples.end')}
            </SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
