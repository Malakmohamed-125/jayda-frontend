import { ArrowLeftRight, BedDouble, LogOut, Printer, Stethoscope, UserPlus } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useParams } from 'react-router';
import { ErrorState } from '@/components/feedback/error-state';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { PageHeader } from '@/components/feedback/page-header';
import { Ltr } from '@/components/patient/bidi-text';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/table';
import type { Schemas } from '@/lib/api/schema';
import { Can } from '@/lib/auth/can';
import { usePermission } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatDate, formatDateTime } from '@/lib/dates/format';
import { useEpisodeText } from '@/features/patient-access/public';
import { endCompanion, requestPacket, simulateFinancialClearance } from '../api/admissions.api';
import { CompanionDialog, ExitDialog, TransferDialog } from '../components/admission-dialogs';
import { PacketPrint } from '../components/packet-print';
import { useAdmissionCommand } from '../hooks/use-admission-command';
import { useAdmission } from '../hooks/use-admission-queries';
import { ADMISSION_TONE, assignmentText, bi } from '../utils/display';

type Dialog = 'transfer' | 'companion' | 'exit' | 'print' | null;

export function AdmissionPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const episodeText = useEpisodeText();
  const { admissionId = '' } = useParams();
  const query = useAdmission(admissionId);
  const { hash } = useLocation();
  // Opened from Discharge administration › Process discharge (#exit): start with the exit dialog.
  const [dialog, setDialog] = useState<Dialog>(() => (hash === '#exit' ? 'exit' : null));
  const canManage = usePermission(PERMISSIONS.admissionManage);
  const canSeeClinical = usePermission(PERMISSIONS.clinicalRead);
  const packet = useAdmissionCommand({
    run: (rowVersion: number, key) => requestPacket(admissionId, rowVersion, key),
  });
  const financial = useAdmissionCommand({
    run: (rowVersion: number, key) => simulateFinancialClearance(admissionId, rowVersion, key),
  });
  const companionEnd = useAdmissionCommand({
    run: (v: { id: string; rowVersion: number }, key) =>
      endCompanion(admissionId, v.id, v.rowVersion, key),
  });
  const loaded = query.isSuccess;
  // Opened from Documents › Admission packet: bring the packet card into view.
  useEffect(() => {
    if (loaded && hash === '#packet')
      document.getElementById('packet')?.scrollIntoView({ block: 'start' });
  }, [loaded, hash]);
  if (query.isPending) return <Skeleton className="h-64" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const a = query.data;
  const active = a.status !== 'discharged';
  const who = (ar: string, en: string) => bi(ar, en, lang);
  const clearance = (c: Schemas['Clearance'] | null) =>
    c ? (
      <span className="flex flex-wrap items-center gap-1">
        <Badge tone="success">
          {t('admissions.detail.doneBy', {
            at: formatDateTime(c.at, lang),
            by: who(c.byNameAr, c.byNameEn),
          })}
        </Badge>
        {c.simulated ? (
          <Badge tone="warning" data-testid="clearance-simulated">
            {t('admissions.detail.simulatedClearance')}
          </Badge>
        ) : null}
      </span>
    ) : (
      <Badge tone="neutral">{t('admissions.detail.pending')}</Badge>
    );
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {t('admissions.detail.title', { no: a.admissionNo })}
            <Badge tone={ADMISSION_TONE[a.status]} data-testid="admission-status">
              {t(`admissions.status.${a.status}`)}
            </Badge>
          </span>
        }
        description={
          <span>
            <Link className="font-semibold text-sky-800 underline" to={`/patients/${a.patientId}`}>
              {bi(a.patientNameAr, a.patientNameEn, lang)}
            </Link>{' '}
            <Ltr className="text-xs">{a.patientMrn}</Ltr> ·{' '}
            {t(`admissions.types.${a.admissionType}`)}
          </span>
        }
        actions={
          <>
            {canSeeClinical && a.encounterId ? (
              <Button asChild variant="secondary">
                <Link to={`/clinical/encounters/${a.encounterId}`}>
                  <Stethoscope aria-hidden="true" />
                  {t('admissions.detail.openEncounter')}
                </Link>
              </Button>
            ) : null}
            {active ? (
              <Can permission={PERMISSIONS.admissionManage}>
                {a.status === 'admitted' ? (
                  <Button
                    variant="secondary"
                    onClick={() => setDialog('transfer')}
                    data-testid="open-transfer"
                  >
                    <ArrowLeftRight aria-hidden="true" />
                    {t('admissions.detail.transfer')}
                  </Button>
                ) : null}
                <Button
                  variant="secondary"
                  onClick={() => setDialog('exit')}
                  data-testid="open-exit"
                >
                  <LogOut aria-hidden="true" />
                  {t('admissions.detail.recordExit')}
                </Button>
              </Can>
            ) : null}
          </>
        }
      />
      {a.status === 'discharged' && a.dischargedAt && a.dischargeType ? (
        <InlineAlert
          tone={a.dischargeType === 'routine' ? 'info' : 'warning'}
          title={t('admissions.detail.discharged', {
            at: formatDateTime(a.dischargedAt, lang),
            type: t(`admissions.dischargeTypes.${a.dischargeType}`),
          })}
        >
          {a.dischargeReason ? <p>{a.dischargeReason}</p> : null}
        </InlineAlert>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t('admissions.detail.details')}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <Row label={t('admissions.columns.attending')}>
                {bi(a.attendingNameAr, a.attendingNameEn, lang)} ·{' '}
                {bi(a.specialtyNameAr, a.specialtyNameEn, lang)}
              </Row>
              <Row label={t('admissions.form.reason')}>{a.reason}</Row>
              <Row label={t('admissions.columns.admittedAt')}>
                {formatDateTime(a.admittedAt, lang)}
              </Row>
              <Row label={t('admissions.detail.admittedBy')}>
                {who(a.admittedByNameAr, a.admittedByNameEn)}
              </Row>
              <Row label={t('admissions.columns.expected')}>
                {formatDate(a.expectedDischargeDate, lang)}
              </Row>
              <Row label={t('admissions.detail.actualDischarge')}>
                <span data-testid="actual-discharge">
                  {a.dischargedAt
                    ? formatDateTime(a.dischargedAt, lang)
                    : t('admissions.detail.notDischarged')}
                </span>
              </Row>
              {a.dischargeCondition ? (
                <Row label={t('admissions.detail.condition')}>
                  <span data-testid="discharge-condition">
                    {t(`admissions.dischargeConditions.${a.dischargeCondition}`)}
                  </span>
                </Row>
              ) : null}
              <Row label={t('admissions.form.contractClient')}>
                {bi(a.contractClientNameAr, a.contractClientNameEn, lang)}
                {a.payerName ? ` · ${a.payerName}` : ''}
              </Row>
              <Row label={t('admissions.form.priceTier')}>
                {bi(a.priceTierNameAr, a.priceTierNameEn, lang)}
              </Row>
              {a.episode ? (
                <Row label={t('patients.episodes.column')}>
                  <span data-testid="admission-episode">{episodeText(a.episode)}</span>
                </Row>
              ) : null}
              {a.guardianOverrideReason ? (
                <Row label={t('admissions.detail.guardianOverride')}>
                  {a.guardianOverrideReason}
                </Row>
              ) : null}
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('admissions.detail.clearance')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-slate-600">{t('admissions.detail.clearanceHint')}</p>
            <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
              <Row label={t('admissions.detail.clinical')}>
                <span data-testid="clinical-clearance">{clearance(a.clinicalClearance)}</span>
              </Row>
              <Row label={t('admissions.detail.financial')}>
                <span data-testid="financial-clearance">{clearance(a.financialClearance)}</span>
              </Row>
            </dl>
            {active && !a.financialClearance ? (
              <Can permission={PERMISSIONS.financialClearanceSimulate}>
                <div className="rounded-lg border border-dashed border-amber-300 p-3">
                  <p className="mb-2 text-xs text-slate-600">
                    {t('admissions.detail.simulateFinancialHint')}
                  </p>
                  <MutationOutcomeAlert
                    outcome={financial.outcome}
                    onVerify={() => void financial.verify()}
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={financial.isPending || financial.isBlocked}
                    onClick={() => void financial.submit(a.rowVersion)}
                    data-testid="simulate-financial"
                  >
                    {t('admissions.detail.simulateFinancial')}
                  </Button>
                </div>
              </Can>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BedDouble aria-hidden="true" className="size-5" />
            {t('admissions.detail.bedHistory')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-2 text-xs text-slate-600">{t('admissions.detail.bedHistoryHint')}</p>
          <Table scrollLabel={t('admissions.detail.bedHistory')} data-testid="bed-history">
            <THead>
              <Tr>
                <Th>{t('admissions.columns.bed')}</Th>
                <Th>{t('admissions.detail.from')}</Th>
                <Th>{t('admissions.detail.to')}</Th>
                <Th>{t('admissions.detail.movedBy')}</Th>
                <Th>{t('admissions.detail.reason')}</Th>
              </Tr>
            </THead>
            <TBody>
              {a.bedAssignments.map((b) => (
                <Tr key={b.id}>
                  <Td>
                    {assignmentText(b, lang)}
                    <span className="block text-xs text-slate-500">
                      {bi(b.wardNameAr, b.wardNameEn, lang)}
                    </span>
                  </Td>
                  <Td>{formatDateTime(b.startedAt, lang)}</Td>
                  <Td>
                    {b.endedAt ? (
                      formatDateTime(b.endedAt, lang)
                    ) : (
                      <Badge tone="info">{t('admissions.detail.current')}</Badge>
                    )}
                  </Td>
                  <Td>
                    {who(b.startedByNameAr, b.startedByNameEn)}
                    {b.endedByNameAr ? (
                      <span className="block text-xs text-slate-500">
                        → {who(b.endedByNameAr, b.endedByNameEn ?? b.endedByNameAr)}
                      </span>
                    ) : null}
                  </Td>
                  <Td>
                    {b.reason ?? '—'}
                    {b.requestedByName ? (
                      <span className="block text-xs text-slate-500" data-testid="requested-by">
                        {t('admissions.detail.requestedByShort', { name: b.requestedByName })}
                      </span>
                    ) : null}
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle>{t('admissions.detail.companions')}</CardTitle>
            {active ? (
              <Can permission={PERMISSIONS.admissionManage}>
                <Button size="sm" variant="secondary" onClick={() => setDialog('companion')}>
                  <UserPlus aria-hidden="true" />
                  {t('admissions.form.addCompanion')}
                </Button>
              </Can>
            ) : null}
          </CardHeader>
          <CardContent>
            <MutationOutcomeAlert
              outcome={companionEnd.outcome}
              onVerify={() => void companionEnd.verify()}
            />
            {a.companions.length === 0 ? (
              <p className="text-sm text-slate-600">{t('admissions.detail.noCompanions')}</p>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm" data-testid="companions">
                {a.companions.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      <span className="font-semibold">{c.fullNameAr}</span> · {c.relationship} ·{' '}
                      <Ltr>{c.phone}</Ltr>
                    </span>
                    {c.endedAt ? (
                      <Badge tone="neutral">
                        {t('admissions.detail.ended', { at: formatDateTime(c.endedAt, lang) })}
                      </Badge>
                    ) : active ? (
                      <Can permission={PERMISSIONS.admissionManage}>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={companionEnd.isPending || companionEnd.isBlocked}
                          onClick={() =>
                            void companionEnd.submit({ id: c.id, rowVersion: a.rowVersion })
                          }
                        >
                          {t('admissions.detail.endCompanion')}
                        </Button>
                      </Can>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card id="packet">
          <CardHeader>
            <CardTitle>{t('admissions.detail.packet')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="text-xs text-slate-600">
              {t('admissions.detail.packetHint', { at: formatDateTime(a.packetRequestedAt, lang) })}
            </p>
            <ul className="text-sm">
              {a.packet.map((d) => (
                <li key={d.kind} className="flex items-center justify-between py-1">
                  <span>{t(`admissions.detail.documents.${d.kind}`)}</span>
                  <span className="flex items-center gap-2">
                    <Ltr className="text-xs text-slate-500">{d.barcode}</Ltr>
                    <Badge tone="warning">{t('admissions.detail.requested')}</Badge>
                  </span>
                </li>
              ))}
            </ul>
            <div data-testid="packet-prints">
              <h3 className="text-sm font-semibold">{t('admissions.detail.printHistory')}</h3>
              {a.packetPrints.length === 0 ? (
                <p className="text-xs text-slate-500">{t('admissions.detail.notPrinted')}</p>
              ) : (
                <ul className="text-xs text-slate-700">
                  {a.packetPrints.map((p) => (
                    <li key={p.id} className="py-0.5" data-testid="packet-print-record">
                      {t(
                        p.isReprint ? 'admissions.detail.reprinted' : 'admissions.detail.printed',
                        {
                          at: formatDateTime(p.at, lang),
                          by: who(p.byNameAr, p.byNameEn),
                        },
                      )}
                      {p.reason ? ` · ${p.reason}` : ''}
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-slate-500">{t('admissions.detail.printNotStored')}</p>
            </div>
            <MutationOutcomeAlert outcome={packet.outcome} onVerify={() => void packet.verify()} />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => setDialog('print')} data-testid="print-packet">
                <Printer aria-hidden="true" />
                {t('admissions.detail.printPacket')}
              </Button>
              {active ? (
                <Can permission={PERMISSIONS.admissionManage}>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={packet.isPending || packet.isBlocked}
                    onClick={() => void packet.submit(a.rowVersion)}
                  >
                    {t('admissions.detail.requestAgain')}
                  </Button>
                </Can>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </div>

      {dialog === 'transfer' ? (
        <TransferDialog admission={a} onClose={() => setDialog(null)} />
      ) : null}
      {dialog === 'companion' ? (
        <CompanionDialog admission={a} onClose={() => setDialog(null)} />
      ) : null}
      {dialog === 'exit' && active && canManage ? (
        <ExitDialog admission={a} onClose={() => setDialog(null)} />
      ) : null}
      {dialog === 'print' ? <PacketPrint admission={a} onClose={() => setDialog(null)} /> : null}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-slate-500">{label}</dt>
      <dd>{children}</dd>
    </>
  );
}
