import { ArrowLeft, CheckCircle2, Printer, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';
import { ErrorState } from '@/components/feedback/error-state';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { PageHeader } from '@/components/feedback/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { usePatient } from '@/features/patient-access/public';
import { usePermission } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatDateTime } from '@/lib/dates/format';
import { changeCaseStatus } from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';
import { CaseMilestones } from '../components/case-milestones';
import {
  CaseSafetyCheck,
  SafetyOverrideHistory,
  SafetyWarningList,
} from '../components/case-safety';
import { ClinicalPatientBanner } from '../components/clinical-patient-banner';
import { CountSheet } from '../components/count-sheet';
import { FormsPanel } from '../components/forms-panel';
import { PacuPanel } from '../components/pacu-panel';
import { PacuOverdueBanner } from '../components/pacu-reminder';
import { ReasonDialog } from '../components/reason-dialog';
import { UsagePanel } from '../components/usage-panel';
import { useClinicalCommand } from '../hooks/use-clinical-command';
import { useCase } from '../hooks/use-clinical-queries';
import { bi, CASE_TONE, patientName } from '../utils/display';
import { OrConsumablesPrint } from '../components/or-consumables-print';

const TABS = ['overview', 'forms', 'counts', 'pacu', 'usage'] as const;
type Tab = (typeof TABS)[number];

/** Surgical case: milestones, team, consent/anaesthesia forms, counts, recovery and usage. */
export function CasePage() {
  const { caseId = '' } = useParams();
  const { t, i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  const record = useCase(caseId);
  const patient = usePatient(record.data?.patientId ?? '');
  const canManage = usePermission(PERMISSIONS.surgeryManage);
  const canPeriop = usePermission(PERMISSIONS.periopWrite);
  const [cancelling, setCancelling] = useState(false);
  const [printingSheet, setPrintingSheet] = useState(false);
  const [finishWarnings, setFinishWarnings] = useState<{ code: string; detail: string }[] | null>(
    null,
  );
  const finishCase = (overrideReason: string | null, key: string) =>
    changeCaseStatus(
      caseId,
      { to: 'done', rowVersion: record.data?.rowVersion ?? 0, overrideReason },
      key,
    );
  const finish = useClinicalCommand({ run: finishCase, invalidate: [clinicalKeys.cases()] });
  // Finishing despite safety warnings needs a documented reason (13 Dec, requirements 9-10).
  const finishOverride = useClinicalCommand({
    run: (reason: string, key) => finishCase(reason, key),
    invalidate: [clinicalKeys.cases()],
  });
  const cancel = useClinicalCommand({
    run: (reason: string, key) =>
      changeCaseStatus(
        caseId,
        { to: 'cancelled', reason, rowVersion: record.data?.rowVersion ?? 0 },
        key,
      ),
    invalidate: [clinicalKeys.cases()],
  });
  if (record.isPending) return <Skeleton className="h-64" />;
  if (record.isError)
    return <ErrorState error={record.error} onRetry={() => void record.refetch()} />;
  const c = record.data;
  const active = c.status !== 'done' && c.status !== 'cancelled';
  const requested = params.get('tab') as Tab | null;
  const tab: Tab = requested && TABS.includes(requested) ? requested : 'overview';
  return (
    <div className="space-y-4">
      <PageHeader
        title={c.procedureText}
        description={t('clinical.surgery.caseMeta', {
          room: c.orRoom,
          at: formatDateTime(c.plannedStart, i18n.language),
        })}
        actions={
          <>
            <Badge tone={CASE_TONE[c.status]}>{t(`clinical.surgery.status.${c.status}`)}</Badge>
            {canManage && c.status === 'in_pacu' ? (
              <Button
                onClick={() =>
                  void finish.submit(null).then((r) => {
                    if (r.status === 'rejected' && r.error.code === 'SAFETY_CHECK_FAILED')
                      setFinishWarnings(r.error.warnings);
                  })
                }
                disabled={finish.isPending || finish.isBlocked}
                data-testid="finish-case"
              >
                <CheckCircle2 aria-hidden="true" />
                {t('clinical.surgery.finish')}
              </Button>
            ) : null}
            {canManage && c.status === 'planned' ? (
              <Button variant="ghost" onClick={() => setCancelling(true)}>
                <XCircle aria-hidden="true" />
                {t('clinical.surgery.cancel')}
              </Button>
            ) : null}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setPrintingSheet(true)}
              data-testid="print-or-consumables"
            >
              <Printer aria-hidden="true" />
              {t('clinical.surgery.printConsumables')}
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link to="/clinical/or">
                <ArrowLeft aria-hidden="true" className="rtl:rotate-180" />
                {t('clinical.surgery.boardTitle')}
              </Link>
            </Button>
          </>
        }
      />
      <MutationOutcomeAlert outcome={finish.outcome} onVerify={() => void finish.verify()} />
      {tab !== 'pacu' ? (
        // The PACU tab shows its own reminder; one alert at a time (13 Dec, requirement 8).
        <PacuOverdueBanner
          record={c}
          onOpen={() =>
            setParams(
              (prev) => {
                const next = new URLSearchParams(prev);
                next.set('tab', 'pacu');
                return next;
              },
              { replace: true },
            )
          }
        />
      ) : null}
      {c.cancelReason ? (
        <InlineAlert
          tone="info"
          title={t('clinical.surgery.cancelledBecause', { reason: c.cancelReason })}
        />
      ) : null}
      {patient.data ? (
        <ClinicalPatientBanner
          patientId={c.patientId}
          name={patientName(c, i18n.language)}
          mrn={c.patientMrn}
          sex={patient.data.sex}
          birthDate={patient.data.birthDate}
          location={t('clinical.surgery.roomN', { n: c.orRoom })}
        />
      ) : (
        <Skeleton className="h-20" />
      )}
      <Tabs
        value={tab}
        onValueChange={(value) =>
          setParams(
            (prev) => {
              const next = new URLSearchParams(prev);
              next.set('tab', value);
              return next;
            },
            { replace: true },
          )
        }
      >
        <TabsList className="flex-wrap">
          {TABS.map((v) => (
            <TabsTrigger key={v} value={v}>
              {t(`clinical.surgery.tabs.${v}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="overview" className="space-y-4 pt-4">
          <Card>
            <CardContent className="space-y-4 pt-6">
              <CaseMilestones record={c} writable={canPeriop && active} />
              {c.status === 'in_pacu' ? <CaseSafetyCheck caseId={c.id} step="finish" /> : null}
              <SafetyOverrideHistory record={c} />
              <dl className="grid gap-2 text-sm sm:grid-cols-4">
                <div>
                  <dt className="text-slate-500">{t('clinical.surgery.anesthesia')}</dt>
                  <dd>
                    {c.anesthesiaType
                      ? t(`clinical.surgery.anesthesiaTypes.${c.anesthesiaType}`)
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t('clinical.surgery.asa')}</dt>
                  <dd>{c.asaClass ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t('clinical.surgery.complexity')}</dt>
                  <dd>{c.complexity ? t(`clinical.surgery.complexities.${c.complexity}`) : '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t('clinical.surgery.team')}</dt>
                  <dd>
                    <ul>
                      {c.team.map((m) => (
                        <li key={`${m.staffId}-${m.role}`}>
                          {t(`clinical.surgery.roles.${m.role}`)}: {bi(m, i18n.language)}
                        </li>
                      ))}
                    </ul>
                  </dd>
                </div>
                {c.sterilityIndicatorLot ? (
                  <div>
                    <dt className="text-slate-500">{t('clinical.surgery.sterilityLot')}</dt>
                    <dd dir="ltr" className="text-start">
                      {c.sterilityIndicatorLot}
                    </dd>
                  </div>
                ) : null}
              </dl>
              {c.pacuHandover ? (
                <div className="rounded-lg border border-slate-200 p-3" data-testid="pacu-handover">
                  <h3 className="font-semibold">{t('clinical.surgery.handover.title')}</h3>
                  <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-3">
                    <div>
                      <dt className="text-slate-500">
                        {t('clinical.surgery.handover.consciousness')}
                      </dt>
                      <dd>{c.pacuHandover.consciousness}</dd>
                    </div>
                    {(['hasPacking', 'hasDrain', 'labsHanded', 'imagingHanded'] as const).map(
                      (k) => (
                        <div key={k}>
                          <dt className="text-slate-500">{t(`clinical.surgery.handover.${k}`)}</dt>
                          <dd>{c.pacuHandover?.[k] ? t('common.yes') : t('common.no')}</dd>
                        </div>
                      ),
                    )}
                    <div>
                      <dt className="text-slate-500">{t('clinical.surgery.handover.orNurse')}</dt>
                      <dd>{c.pacuHandover.orNurseNameAr}</dd>
                    </div>
                    {c.pacuHandover.notes ? (
                      <div className="sm:col-span-3">
                        <dt className="text-slate-500">{t('clinical.surgery.handover.notes')}</dt>
                        <dd>{c.pacuHandover.notes}</dd>
                      </div>
                    ) : null}
                  </dl>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="forms" className="pt-4">
          <FormsPanel scope={{ patientId: c.patientId, caseId: c.id }} writable={active} />
        </TabsContent>
        <TabsContent value="counts" className="pt-4">
          <Card>
            <CardContent className="pt-6">
              <CountSheet caseId={c.id} writable={canPeriop && active} />
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="pacu" className="pt-4">
          <Card>
            <CardContent className="pt-6">
              <PacuPanel record={c} writable={canPeriop} />
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="usage" className="pt-4">
          <UsagePanel
            scope={{ caseId: c.id }}
            patientId={c.patientId}
            writable={active}
            defaultContext="or"
          />
        </TabsContent>
      </Tabs>
      {printingSheet ? (
        <OrConsumablesPrint record={c} onClose={() => setPrintingSheet(false)} />
      ) : null}
      {finishWarnings ? (
        <ReasonDialog
          title={t('clinical.safety.overrideTitle')}
          details={<SafetyWarningList warnings={finishWarnings} />}
          label={t('clinical.safety.overrideLabel')}
          submitLabel={t('clinical.safety.proceed')}
          command={finishOverride}
          onClose={() => setFinishWarnings(null)}
        />
      ) : null}
      {cancelling ? (
        <ReasonDialog
          title={t('clinical.surgery.cancelTitle')}
          label={t('clinical.common.reason')}
          submitLabel={t('clinical.surgery.cancel')}
          destructive
          command={cancel}
          onClose={() => setCancelling(false)}
        />
      ) : null}
    </div>
  );
}
