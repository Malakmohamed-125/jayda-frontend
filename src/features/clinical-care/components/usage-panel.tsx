import { Minus, PackagePlus, Plus, ScanBarcode, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import {
  KeepOnDeviceButton,
  OfflineCaptureNotice,
} from '@/components/feedback/offline-capture-notice';
import { FormField } from '@/components/forms/form-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import type { Schemas } from '@/lib/api/schema';
import { usePermission } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatDateTime } from '@/lib/dates/format';
import { useOfflineCommand } from '@/lib/offline/use-offline-command';
import { recordUsage, reverseUsage } from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';
import { useClinicalCommand } from '../hooks/use-clinical-command';
import { useClinicalReference, useUsage } from '../hooks/use-clinical-queries';
import { bi } from '../utils/display';
import { ReasonDialog } from './reason-dialog';

type Context = Schemas['UsageContext'];
interface Line {
  itemCode: string;
  qty: number;
  sizeSpec: string;
}

const usageScope = [...clinicalKeys.all, 'usage'];

function UsageEntry({
  scope,
  patientId,
  defaultContext,
}: {
  scope: { encounterId?: string; caseId?: string };
  patientId: string;
  defaultContext: Context;
}) {
  const { t, i18n } = useTranslation();
  const reference = useClinicalReference();
  const items = reference.data?.usageItems ?? [];
  const kits = reference.data?.kits ?? [];
  const [context, setContext] = useState<Context>(defaultContext);
  const [lines, setLines] = useState<Line[]>([]);
  const [kitCode, setKitCode] = useState<string | null>(null);
  const [scan, setScan] = useState('');
  const [scanError, setScanError] = useState(false);
  const command = useClinicalCommand({
    run: (body: Schemas['UsageCreate'], key) => recordUsage(body, key),
    invalidate: [usageScope],
    onDone: () => clear(),
  });
  const offline = useOfflineCommand('usage', { patientId }, command);
  function clear() {
    setLines([]);
    setKitCode(null);
  }
  const add = (itemCode: string, qty = 1) =>
    setLines((ls) => {
      const found = ls.find((l) => l.itemCode === itemCode && l.sizeSpec === '');
      if (found)
        return ls.map((l) => (l === found ? { ...l, qty: Math.min(500, l.qty + qty) } : l));
      return [...ls, { itemCode, qty, sizeSpec: '' }];
    });
  return (
    <div className="space-y-3" data-testid="usage-entry">
      <div className="grid gap-3 sm:grid-cols-3">
        <FormField label={t('clinical.usage.context')}>
          <NativeSelect value={context} onChange={(e) => setContext(e.target.value as Context)}>
            {(['or', 'anesthesia', 'pacu', 'ward', 'nursery'] as const).map((c) => (
              <option key={c} value={c}>
                {t(`clinical.usage.contexts.${c}`)}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField label={t('clinical.usage.kit')}>
          <NativeSelect
            value={kitCode ?? ''}
            onChange={(e) => {
              const kit = kits.find((k) => k.code === e.target.value);
              setKitCode(kit?.code ?? null);
              if (kit)
                setLines(
                  kit.items.map((i) => ({ itemCode: i.itemCode, qty: i.qty, sizeSpec: '' })),
                );
            }}
          >
            <option value="">—</option>
            {kits.map((k) => (
              <option key={k.code} value={k.code}>
                {bi(k, i18n.language)}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const item = items.find((i) => i.barcode !== null && i.barcode === scan.trim());
            setScanError(!item);
            if (item) {
              add(item.code);
              setScan('');
            }
          }}
        >
          <FormField
            label={
              <span className="flex items-center gap-1">
                <ScanBarcode aria-hidden="true" className="size-4" />
                {t('clinical.usage.scan')}
              </span>
            }
            error={scanError ? t('clinical.usage.unknownBarcode') : undefined}
          >
            <Input
              dir="ltr"
              value={scan}
              onChange={(e) => setScan(e.target.value)}
              data-testid="usage-scan"
            />
          </FormField>
        </form>
      </div>
      <div className="flex flex-wrap gap-2" aria-label={t('clinical.usage.quickAdd')} role="group">
        {items.map((item) => (
          <Button
            key={item.code}
            type="button"
            size="sm"
            variant="soft"
            onClick={() => add(item.code)}
          >
            <Plus aria-hidden="true" />
            {bi(item, i18n.language)}
          </Button>
        ))}
      </div>
      {lines.length ? (
        <ul
          className="divide-y divide-slate-100 rounded-md border border-slate-200"
          data-testid="usage-lines"
        >
          {lines.map((l, idx) => {
            const item = items.find((i) => i.code === l.itemCode);
            return (
              <li
                key={`${l.itemCode}-${idx}`}
                className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm"
              >
                <span className="font-medium">{item ? bi(item, i18n.language) : l.itemCode}</span>
                {item?.sizeSpecs?.length ? (
                  <NativeSelect
                    aria-label={t('clinical.usage.size')}
                    className="w-28"
                    value={l.sizeSpec}
                    onChange={(e) =>
                      setLines((ls) =>
                        ls.map((x, j) => (j === idx ? { ...x, sizeSpec: e.target.value } : x)),
                      )
                    }
                  >
                    <option value="">{t('clinical.usage.size')}</option>
                    {item.sizeSpecs.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </NativeSelect>
                ) : null}
                <span className="ms-auto flex items-center gap-1">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={t('clinical.usage.decrease')}
                    onClick={() =>
                      setLines((ls) =>
                        ls.flatMap((x, j) =>
                          j === idx ? (x.qty > 1 ? [{ ...x, qty: x.qty - 1 }] : []) : [x],
                        ),
                      )
                    }
                  >
                    <Minus aria-hidden="true" />
                  </Button>
                  <span dir="ltr" className="w-8 text-center font-semibold" aria-live="polite">
                    {l.qty}
                  </span>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={t('clinical.usage.increase')}
                    onClick={() =>
                      setLines((ls) =>
                        ls.map((x, j) => (j === idx ? { ...x, qty: Math.min(500, x.qty + 1) } : x)),
                      )
                    }
                  >
                    <Plus aria-hidden="true" />
                  </Button>
                  <span className="text-xs text-slate-500">{item?.unit}</span>
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
      <OfflineCaptureNotice
        online={offline.online}
        kept={offline.kept}
        keepError={offline.keepError}
      />
      <MutationOutcomeAlert
        outcome={command.outcome}
        onVerify={() => void command.verify()}
        uncertainAction={
          offline.canKeepUncertain ? (
            <KeepOnDeviceButton
              onKeep={() =>
                void offline.keepUncertain().then((ok) => {
                  if (ok) clear();
                })
              }
            />
          ) : null
        }
      />
      <div className="flex justify-end">
        <Button
          disabled={lines.length === 0 || command.isPending || command.isBlocked}
          onClick={() =>
            void offline
              .submit({
                patientId,
                encounterId: scope.encounterId ?? null,
                caseId: scope.caseId ?? null,
                context,
                kitCode,
                entries: lines.map((l) => ({
                  itemCode: l.itemCode,
                  qty: l.qty,
                  sizeSpec: l.sizeSpec || null,
                })),
              })
              .then((result) => {
                if (result === 'kept') clear();
              })
          }
        >
          <PackagePlus aria-hidden="true" />
          {command.isPending ? t('common.states.saving') : t('clinical.usage.record')}
        </Button>
      </div>
    </div>
  );
}

function ReverseButton({ usage }: { usage: Schemas['ItemUsage'] }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const command = useClinicalCommand({
    run: (reason: string, key) => reverseUsage(usage.id, reason, key),
    invalidate: [usageScope],
  });
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        <Undo2 aria-hidden="true" />
        {t('clinical.usage.reverse')}
      </Button>
      {open ? (
        <ReasonDialog
          title={t('clinical.usage.reverseTitle')}
          label={t('clinical.common.reason')}
          submitLabel={t('clinical.usage.reverse')}
          destructive
          command={command}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

/** Consumables used for a patient (FAP B3). Stock deduction is DEP (inventory module not built). */
export function UsagePanel({
  scope,
  patientId,
  writable,
  defaultContext = 'ward',
}: {
  scope: { encounterId?: string; caseId?: string };
  patientId: string;
  writable: boolean;
  defaultContext?: Context;
}) {
  const { t, i18n } = useTranslation();
  const canWrite = usePermission(PERMISSIONS.usageWrite) && writable;
  const usage = useUsage(scope);
  const rows = [...(usage.data ?? [])].sort((a, b) => b.eventAt.localeCompare(a.eventAt));
  return (
    <div className="space-y-4">
      {canWrite ? (
        <Card>
          <CardHeader>
            <CardTitle>{t('clinical.usage.new')}</CardTitle>
          </CardHeader>
          <CardContent>
            <UsageEntry scope={scope} patientId={patientId} defaultContext={defaultContext} />
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>{t('clinical.usage.title')}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-2 text-xs text-slate-500">{t('clinical.usage.stockDep')}</p>
          {usage.isPending ? (
            <Skeleton className="h-24" />
          ) : usage.isError ? (
            <ErrorState error={usage.error} onRetry={() => void usage.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState title={t('clinical.usage.empty')} />
          ) : (
            <ul className="divide-y divide-slate-100" data-testid="usage-list">
              {rows.map((u) => (
                <li key={u.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                  <span
                    className={
                      u.status === 'reversed' ? 'text-slate-400 line-through' : 'font-medium'
                    }
                  >
                    {i18n.language === 'en' ? u.itemNameEn : u.itemNameAr}
                    {u.sizeSpec ? ` (${u.sizeSpec})` : ''}
                  </span>
                  <span dir="ltr" className={u.qty < 0 ? 'text-red-700' : ''}>
                    × {u.qty}
                  </span>
                  <Badge tone="neutral">{t(`clinical.usage.contexts.${u.context}`)}</Badge>
                  {u.status !== 'active' ? (
                    <Badge tone="warning">{t(`clinical.usage.status.${u.status}`)}</Badge>
                  ) : null}
                  <span className="text-xs text-slate-500">
                    {formatDateTime(u.eventAt, i18n.language)} ·{' '}
                    {i18n.language === 'en' ? u.recordedByNameEn : u.recordedByNameAr}
                  </span>
                  {u.reason ? <span className="text-xs text-slate-500">· {u.reason}</span> : null}
                  {canWrite && u.status === 'active' ? (
                    <span className="ms-auto">
                      <ReverseButton usage={u} />
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
