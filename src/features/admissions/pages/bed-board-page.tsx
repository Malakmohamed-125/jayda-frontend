import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ErrorState } from '@/components/feedback/error-state';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { PageHeader } from '@/components/feedback/page-header';
import { FormField } from '@/components/forms/form-field';
import { SubmitButton } from '@/components/forms/submit-readiness';
import { Ltr } from '@/components/patient/bidi-text';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import type { Schemas } from '@/lib/api/schema';
import { usePermission } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { cn } from '@/lib/utils/cn';
import { setBedStatus } from '../api/admissions.api';
import { useAdmissionCommand } from '../hooks/use-admission-command';
import { useBeds } from '../hooks/use-admission-queries';
import { BED_STATUSES, BED_TILE, BED_TONE, bi } from '../utils/display';
import { useFieldErrorText } from '../utils/form-errors';

type Bed = Schemas['Bed'];
type Target = Schemas['BedStatusInput']['status'];

const NEXT: Partial<Record<Schemas['BedStatus'], Target[]>> = {
  cleaning: ['vacant', 'out_of_service'],
  vacant: ['out_of_service'],
  out_of_service: ['vacant'],
};

/** Live room and bed board (FAP Module 1). Status is shown as text and colour. */
export function BedBoardPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const beds = useBeds();
  const [ward, setWard] = useState('');
  // Pressing a status shows only the beds in that status (10 Dec); pressing it again shows all.
  const [statusFilter, setStatusFilter] = useState<Schemas['BedStatus'] | null>(null);
  const [editing, setEditing] = useState<{ bed: Bed; to: Target } | null>(null);
  const canManage = usePermission(PERMISSIONS.bedStatusManage);
  const canAdmit = usePermission(PERMISSIONS.admissionManage);
  if (beds.isPending) return <Skeleton className="h-64" />;
  if (beds.isError) return <ErrorState error={beds.error} onRetry={() => void beds.refetch()} />;
  const wards = [...new Map(beds.data.map((b) => [b.wardId, b])).values()];
  const inWardFilter = beds.data.filter((b) => !ward || b.wardId === ward);
  const vacant = inWardFilter.filter((b) => b.status === 'vacant').length;
  const shown = inWardFilter.filter((b) => !statusFilter || b.status === statusFilter);
  const label = (to: Target) =>
    to === 'vacant'
      ? t('admissions.beds.markClean')
      : to === 'out_of_service'
        ? t('admissions.beds.markOutOfService')
        : t('admissions.beds.markInService');
  return (
    <div className="space-y-4">
      <PageHeader
        title={t('admissions.beds.title')}
        description={t('admissions.beds.description')}
      />
      <div className="flex flex-wrap items-center gap-3">
        <NativeSelect
          className="max-w-xs"
          aria-label={t('admissions.beds.ward')}
          value={ward}
          onChange={(e) => setWard(e.target.value)}
        >
          <option value="">{t('admissions.beds.allWards')}</option>
          {wards.map((w) => (
            <option key={w.wardId} value={w.wardId}>
              {bi(w.wardNameAr, w.wardNameEn, lang)}
            </option>
          ))}
        </NativeSelect>
        <p className="text-sm text-slate-700" data-testid="bed-summary">
          {t('admissions.beds.summary', { vacant, total: inWardFilter.length })}
        </p>
        <div
          className="flex flex-wrap gap-1"
          role="group"
          aria-label={t('admissions.beds.legend')}
          data-testid="bed-status-filter"
        >
          <button
            type="button"
            aria-pressed={statusFilter === null}
            onClick={() => setStatusFilter(null)}
            data-testid="bed-filter-all"
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-semibold',
              statusFilter === null
                ? 'border-teal-700 bg-teal-700 text-white'
                : 'border-slate-300 bg-white text-slate-700',
            )}
          >
            {t('admissions.beds.filterAll', { count: inWardFilter.length })}
          </button>
          {BED_STATUSES.map((s) => {
            const count = inWardFilter.filter((b) => b.status === s).length;
            return (
              <button
                key={s}
                type="button"
                aria-pressed={statusFilter === s}
                onClick={() => setStatusFilter(statusFilter === s ? null : s)}
                data-testid={`bed-filter-${s}`}
                className={cn(
                  'rounded-full ring-offset-1',
                  statusFilter === s && 'ring-2 ring-teal-700',
                )}
              >
                <Badge tone={BED_TONE[s]}>
                  {t(`admissions.beds.status.${s}`)} ({count})
                </Badge>
              </button>
            );
          })}
        </div>
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-slate-600" data-testid="bed-filter-empty">
          {t('admissions.beds.filterEmpty')}
        </p>
      ) : null}
      {wards
        .filter((w) => (!ward || w.wardId === ward) && shown.some((b) => b.wardId === w.wardId))
        .map((w) => {
          const inWard = shown.filter((b) => b.wardId === w.wardId);
          const rooms = [...new Map(inWard.map((b) => [b.roomId, b])).values()];
          return (
            <Card key={w.wardId}>
              <CardHeader>
                <CardTitle>{bi(w.wardNameAr, w.wardNameEn, lang)}</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {rooms.map((r) => (
                  <section
                    key={r.roomId}
                    className="rounded-lg border border-slate-200 p-3"
                    aria-label={bi(r.roomNameAr, r.roomNameEn, lang)}
                  >
                    <h3 className="mb-2 flex items-center justify-between text-sm font-bold">
                      {bi(r.roomNameAr, r.roomNameEn, lang)}
                      <span className="text-xs font-normal text-slate-500">
                        {t(`admissions.beds.roomTypes.${r.roomType}`)}
                      </span>
                    </h3>
                    <ul className="space-y-2">
                      {inWard
                        .filter((b) => b.roomId === r.roomId)
                        .map((b) => (
                          <li
                            key={b.id}
                            className={cn('rounded-md border p-2 text-sm', BED_TILE[b.status])}
                            data-testid={`bed-${b.code}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold">
                                {t('admissions.beds.bed', { code: b.code })}
                              </span>
                              <Badge tone={BED_TONE[b.status]}>
                                {t(`admissions.beds.status.${b.status}`)}
                              </Badge>
                            </div>
                            {b.patientNameAr ? (
                              <p className="mt-1">
                                {bi(b.patientNameAr, b.patientNameEn, lang)}{' '}
                                <Ltr className="text-xs text-slate-600">{b.patientMrn}</Ltr>
                              </p>
                            ) : null}
                            <div className="mt-1 flex flex-wrap gap-1">
                              {b.admissionId ? (
                                <Button asChild size="sm" variant="link" className="px-0">
                                  <Link to={`/admissions/${b.admissionId}`}>
                                    {t('admissions.beds.openAdmission')}
                                  </Link>
                                </Button>
                              ) : null}
                              {canAdmit && b.status === 'vacant' ? (
                                <Button asChild size="sm" data-testid={`bed-${b.code}-admit`}>
                                  <Link to={`/admissions/new?bedId=${encodeURIComponent(b.id)}`}>
                                    {t('admissions.beds.admitHere')}
                                  </Link>
                                </Button>
                              ) : null}
                              {canManage
                                ? (NEXT[b.status] ?? []).map((to) => (
                                    <Button
                                      key={to}
                                      size="sm"
                                      variant="secondary"
                                      onClick={() => setEditing({ bed: b, to })}
                                      data-testid={`bed-${b.code}-${to}`}
                                    >
                                      {label(to)}
                                    </Button>
                                  ))
                                : null}
                            </div>
                          </li>
                        ))}
                    </ul>
                  </section>
                ))}
              </CardContent>
            </Card>
          );
        })}
      {editing ? (
        <BedStatusDialog
          bed={editing.bed}
          to={editing.to}
          title={label(editing.to)}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}

function BedStatusDialog({
  bed,
  to,
  title,
  onClose,
}: {
  bed: Bed;
  to: Target;
  title: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const errorText = useFieldErrorText();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | undefined>();
  const command = useAdmissionCommand({
    run: (body: Schemas['BedStatusInput'], key) => setBedStatus(bed.id, body, key),
    onDone: onClose,
  });
  const needsReason = to === 'out_of_service';
  return (
    <Dialog open onOpenChange={(o) => !o && !command.isPending && onClose()}>
      <DialogContent
        title={t('admissions.beds.statusTitle', { code: bed.code })}
        description={title}
      >
        <form
          noValidate
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (needsReason && reason.trim().length < 3) {
              setError('required');
              return;
            }
            void command.submit({
              status: to,
              reason: reason.trim() || null,
              rowVersion: bed.rowVersion,
            });
          }}
        >
          {needsReason ? (
            <FormField
              label={t('admissions.beds.outOfServiceReason')}
              required
              error={errorText(error)}
            >
              <Input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
            </FormField>
          ) : null}
          <MutationOutcomeAlert outcome={command.outcome} onVerify={() => void command.verify()} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose} disabled={command.isPending}>
              {t('common.actions.close')}
            </Button>
            <SubmitButton
              ready={!needsReason || reason.trim().length >= 3}
              missing={needsReason && reason.trim().length < 3 ? 1 : 0}
              pending={command.isPending}
              pendingLabel={t('common.states.saving')}
              disabled={command.isPending || command.isBlocked}
              data-testid="confirm-bed-status"
            >
              {title}
            </SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
