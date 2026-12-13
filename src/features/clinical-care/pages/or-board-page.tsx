import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ErrorState } from '@/components/feedback/error-state';
import { PageHeader } from '@/components/feedback/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DateInput } from '@/components/forms/date-input';
import { Skeleton } from '@/components/ui/skeleton';
import { usePermission } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatTime, hospitalDate } from '@/lib/dates/format';
import { NewCaseDialog } from '../components/new-case-dialog';
import { PacuDueBadge } from '../components/pacu-reminder';
import { useCases, useClinicalReference } from '../hooks/use-clinical-queries';
import { CASE_TONE, patientName } from '../utils/display';

/** Operating-room board: one column per room for the chosen day (manual cases; scheduler is DEP). */
export function OrBoardPage() {
  const { t, i18n } = useTranslation();
  const canManage = usePermission(PERMISSIONS.surgeryManage);
  const reference = useClinicalReference();
  const [date, setDate] = useState(hospitalDate());
  const cases = useCases({ date });
  const [newIn, setNewIn] = useState<number | null>(null);
  const rooms = reference.data?.orRooms ?? [1, 2, 3, 4];
  return (
    <div className="space-y-4">
      <PageHeader
        title={t('clinical.surgery.boardTitle')}
        description={t('clinical.surgery.boardDescription')}
        actions={
          <DateInput
            className="w-44"
            aria-label={t('clinical.surgery.date')}
            value={date}
            onChange={(v) => {
              if (/^\d{4}-\d{2}-\d{2}$/.test(v)) setDate(v);
            }}
          />
        }
      />
      {cases.isError ? (
        <ErrorState error={cases.error} onRetry={() => void cases.refetch()} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" data-testid="or-board">
          {rooms.map((room) => {
            const list = (cases.data ?? [])
              .filter((c) => c.orRoom === room)
              .sort((a, b) => a.plannedStart.localeCompare(b.plannedStart));
            return (
              <Card key={room} data-testid={`or-room-${room}`}>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>{t('clinical.surgery.roomN', { n: room })}</CardTitle>
                  {canManage ? (
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={t('clinical.surgery.newCaseIn', { n: room })}
                      onClick={() => setNewIn(room)}
                    >
                      <Plus aria-hidden="true" />
                    </Button>
                  ) : null}
                </CardHeader>
                <CardContent className="space-y-2">
                  {cases.isPending ? (
                    <Skeleton className="h-16" />
                  ) : list.length === 0 ? (
                    <p className="text-sm text-slate-500">{t('clinical.surgery.noCases')}</p>
                  ) : (
                    list.map((c) => (
                      <Link
                        key={c.id}
                        to={`/clinical/surgery/${c.id}`}
                        className="block rounded-lg border border-slate-200 p-2 text-sm hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:outline-none"
                        data-testid="case-card"
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span dir="ltr" className="font-semibold">
                            {formatTime(c.plannedStart, i18n.language)}
                          </span>
                          <Badge tone={CASE_TONE[c.status]}>
                            {t(`clinical.surgery.status.${c.status}`)}
                          </Badge>
                        </span>
                        <span className="block font-medium">{patientName(c, i18n.language)}</span>
                        <span className="block text-slate-600">{c.procedureText}</span>
                        {c.status === 'in_pacu' ? (
                          <span className="mt-1 block">
                            <PacuDueBadge record={c} />
                          </span>
                        ) : null}
                      </Link>
                    ))
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
      {newIn !== null ? (
        <NewCaseDialog date={date} room={newIn} onClose={() => setNewIn(null)} />
      ) : null}
    </div>
  );
}
