import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Ltr } from '@/components/patient/bidi-text';
import { ConfirmDialog } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/table';
import { Can } from '@/lib/auth/can';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { useRelatedPersons } from '../hooks/use-patient-queries';
import { useRemoveRelatedPerson } from '../hooks/use-related-person-mutations';
import type { RelatedPerson } from '../types/patient.types';
import { RelatedPersonDialog } from './related-person-dialog';

export function RelatedPersonsTab({
  patientId,
  editable,
}: {
  patientId: string;
  editable: boolean;
}) {
  const { t } = useTranslation();
  const query = useRelatedPersons(patientId);
  const remove = useRemoveRelatedPerson(patientId);
  const [dialog, setDialog] = useState<{ person: RelatedPerson | null } | null>(null);
  const [toRemove, setToRemove] = useState<RelatedPerson | null>(null);

  if (query.isPending) return <Skeleton className="h-24" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  return (
    <div className="space-y-3">
      {editable ? (
        <Can permission={PERMISSIONS.patientRelatedWrite}>
          <div className="flex justify-end">
            <Button
              variant="secondary"
              onClick={() => {
                setDialog({ person: null });
              }}
            >
              <Plus aria-hidden="true" />
              {t('patients.related.add')}
            </Button>
          </div>
        </Can>
      ) : null}
      {remove.isError ? <ErrorState error={remove.error} /> : null}
      {query.data.length === 0 ? (
        <EmptyState title={t('patients.related.empty')} />
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <THead>
              <Tr>
                <Th>{t('patients.related.fullName')}</Th>
                <Th>{t('patients.related.relation')}</Th>
                <Th>{t('patients.related.phone')}</Th>
                <Th>{t('patients.related.nationalId')}</Th>
                <Th />
              </Tr>
            </THead>
            <TBody>
              {query.data.map((person) => (
                <Tr key={person.id}>
                  <Td className="font-semibold">
                    {person.fullName}
                    <span className="ms-2 inline-flex gap-1">
                      {person.isGuarantor ? (
                        <Badge tone="info">{t('patients.related.isGuarantor')}</Badge>
                      ) : null}
                      {person.isConsentSignatory ? (
                        <Badge tone="primary">{t('patients.related.isConsentSignatory')}</Badge>
                      ) : null}
                    </span>
                  </Td>
                  <Td>{t(`patients.related.relations.${person.relation}`)}</Td>
                  <Td>{person.phone ? <Ltr>{person.phone}</Ltr> : '—'}</Td>
                  <Td>{person.nationalId ? <Ltr>{person.nationalId}</Ltr> : '—'}</Td>
                  <Td className="text-end">
                    {editable ? (
                      <Can permission={PERMISSIONS.patientRelatedWrite}>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`${t('patients.related.edit')}: ${person.fullName}`}
                          onClick={() => {
                            setDialog({ person });
                          }}
                        >
                          <Pencil aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`${t('patients.related.remove')}: ${person.fullName}`}
                          onClick={() => {
                            setToRemove(person);
                          }}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </Can>
                    ) : null}
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </div>
      )}
      {dialog ? (
        <RelatedPersonDialog
          patientId={patientId}
          person={dialog.person}
          onClose={() => {
            setDialog(null);
          }}
        />
      ) : null}
      <ConfirmDialog
        open={toRemove !== null}
        onOpenChange={(open) => {
          if (!open) setToRemove(null);
        }}
        title={t('patients.related.removeTitle')}
        description={t('patients.related.removeDescription', { name: toRemove?.fullName ?? '' })}
        confirmLabel={t('patients.related.remove')}
        cancelLabel={t('common.actions.cancel')}
        destructive
        pending={remove.isPending}
        onConfirm={() => {
          if (!toRemove) return;
          remove.mutate(toRemove.id, {
            onSuccess: () => {
              toast.success(t('patients.related.removed'));
              setToRemove(null);
            },
            onError: () => {
              setToRemove(null);
            },
          });
        }}
      />
    </div>
  );
}
