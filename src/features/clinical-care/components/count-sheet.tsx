import { CheckCircle2, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorState } from '@/components/feedback/error-state';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { FormField } from '@/components/forms/form-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TBody, THead, Td, Th, Tr } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import type { Schemas } from '@/lib/api/schema';
import { useSession } from '@/lib/auth/auth-store';
import { formatDateTime } from '@/lib/dates/format';
import { addCountLine, signOffCount, updateCountLine } from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';
import { useClinicalCommand } from '../hooks/use-clinical-command';
import { useClinicalReference, useCounts } from '../hooks/use-clinical-queries';
import { bi } from '../utils/display';
import { ProvisionalNote } from './provisional-note';

type Line = Schemas['CountLine'];
const toInt = (v: string): number | null => (/^\d+$/.test(v.trim()) ? Number(v) : null);

function LineRow({ caseId, line, locked }: { caseId: string; line: Line; locked: boolean }) {
  const { t } = useTranslation();
  const [added, setAdded] = useState(String(line.addedCount));
  const [closing, setClosing] = useState(line.closingCount?.toString() ?? '');
  const [final, setFinal] = useState(line.finalCount?.toString() ?? '');
  const command = useClinicalCommand({
    run: (body: Schemas['CountLineUpdate'], key) => updateCountLine(caseId, line.id, body, key),
    invalidate: [clinicalKeys.counts(caseId)],
  });
  const expected = line.initialCount + (toInt(added) ?? 0);
  const mismatch = (v: string) => v !== '' && toInt(v) !== expected;
  const dirty =
    added !== String(line.addedCount) ||
    closing !== (line.closingCount?.toString() ?? '') ||
    final !== (line.finalCount?.toString() ?? '');
  const valid =
    toInt(added) !== null &&
    (closing === '' || toInt(closing) !== null) &&
    (final === '' || toInt(final) !== null);
  return (
    <Tr data-testid="count-line">
      <Td className="font-medium">{line.itemType}</Td>
      <Td dir="ltr">{line.initialCount}</Td>
      <Td>
        <Input
          aria-label={t('clinical.counts.added')}
          dir="ltr"
          className="w-20"
          disabled={locked}
          value={added}
          onChange={(e) => setAdded(e.target.value)}
        />
      </Td>
      <Td dir="ltr" className="font-semibold">
        {expected}
      </Td>
      <Td>
        <Input
          aria-label={t('clinical.counts.closing')}
          dir="ltr"
          className={`w-20 ${mismatch(closing) ? 'border-red-500' : ''}`}
          disabled={locked}
          value={closing}
          onChange={(e) => setClosing(e.target.value)}
        />
      </Td>
      <Td>
        <Input
          aria-label={t('clinical.counts.final')}
          dir="ltr"
          className={`w-20 ${mismatch(final) ? 'border-red-500' : ''}`}
          disabled={locked}
          value={final}
          onChange={(e) => setFinal(e.target.value)}
        />
      </Td>
      <Td>
        {!locked && dirty ? (
          <Button
            size="sm"
            variant="secondary"
            disabled={!valid || command.isPending || command.isBlocked}
            onClick={() =>
              void command.submit({
                rowVersion: line.rowVersion,
                addedCount: toInt(added) ?? 0,
                closingCount: toInt(closing),
                finalCount: toInt(final),
              })
            }
          >
            {t('common.actions.save')}
          </Button>
        ) : mismatch(closing) || mismatch(final) ? (
          <Badge tone="danger">{t('clinical.counts.mismatch')}</Badge>
        ) : line.finalCount !== null ? (
          <CheckCircle2 aria-label={t('clinical.counts.ok')} className="size-5 text-emerald-600" />
        ) : null}
        <MutationOutcomeAlert outcome={command.outcome} onVerify={() => void command.verify()} />
      </Td>
    </Tr>
  );
}

function AddLine({ caseId }: { caseId: string }) {
  const { t } = useTranslation();
  const [itemType, setItemType] = useState('');
  const [initial, setInitial] = useState('');
  const command = useClinicalCommand({
    run: (body: Schemas['CountLineCreate'], key) => addCountLine(caseId, body, key),
    invalidate: [clinicalKeys.counts(caseId)],
    onDone: () => {
      setItemType('');
      setInitial('');
    },
  });
  const n = toInt(initial);
  return (
    <form
      noValidate
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (itemType.trim().length < 2 || n === null) return;
        void command.submit({ itemType: itemType.trim(), initialCount: n });
      }}
    >
      <FormField label={t('clinical.counts.itemType')}>
        <Input value={itemType} maxLength={60} onChange={(e) => setItemType(e.target.value)} />
      </FormField>
      <FormField label={t('clinical.counts.initial')}>
        <Input
          dir="ltr"
          className="w-24"
          value={initial}
          onChange={(e) => setInitial(e.target.value)}
        />
      </FormField>
      <Button
        type="submit"
        variant="soft"
        disabled={itemType.trim().length < 2 || n === null || command.isPending}
      >
        <Plus aria-hidden="true" />
        {t('clinical.counts.addLine')}
      </Button>
      <MutationOutcomeAlert outcome={command.outcome} onVerify={() => void command.verify()} />
    </form>
  );
}

function SignOff({ caseId, sheet }: { caseId: string; sheet: Schemas['CountSheet'] }) {
  const { t, i18n } = useTranslation();
  const session = useSession();
  const reference = useClinicalReference();
  const nurses = (reference.data?.staff ?? []).filter(
    (s) => s.roles.some((r) => r === 'nurse' || r === 'or_nurse') && s.id !== session?.user.id,
  );
  const [verifier, setVerifier] = useState('');
  const [override, setOverride] = useState('');
  const command = useClinicalCommand({
    run: (body: Schemas['CountSignOff'], key) => signOffCount(caseId, body, key),
    invalidate: [clinicalKeys.counts(caseId)],
  });
  const complete =
    sheet.lines.length > 0 &&
    sheet.lines.every((l) => l.closingCount !== null && l.finalCount !== null);
  return (
    <form
      noValidate
      className="space-y-2 rounded-lg border border-slate-200 p-3"
      data-testid="count-sign-off"
      onSubmit={(e) => {
        e.preventDefault();
        if (!verifier || (!sheet.reconciled && override.trim().length < 3)) return;
        void command.submit({
          verifiedByStaffId: verifier,
          overrideReason: sheet.reconciled ? null : override.trim(),
        });
      }}
    >
      {!complete ? (
        <p className="text-sm text-slate-600">{t('clinical.counts.completeFirst')}</p>
      ) : null}
      <FormField label={t('clinical.counts.verifiedBy')} hint={t('clinical.counts.verifierHint')}>
        <NativeSelect
          value={verifier}
          onChange={(e) => setVerifier(e.target.value)}
          disabled={!complete}
        >
          <option value="">{t('clinical.common.select')}</option>
          {nurses.map((s) => (
            <option key={s.id} value={s.id}>
              {bi(s, i18n.language)}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      {complete && !sheet.reconciled ? (
        <>
          <InlineAlert tone="danger" title={t('clinical.counts.discrepancy')} />
          <FormField label={t('clinical.surgery.overrideReason')} required>
            <Textarea
              rows={2}
              maxLength={500}
              value={override}
              onChange={(e) => setOverride(e.target.value)}
            />
          </FormField>
        </>
      ) : null}
      <MutationOutcomeAlert outcome={command.outcome} onVerify={() => void command.verify()} />
      <div className="flex justify-end">
        <Button
          type="submit"
          disabled={!complete || !verifier || command.isPending || command.isBlocked}
        >
          {t('clinical.counts.signOff')}
        </Button>
      </div>
    </form>
  );
}

/** Swab/instrument count sheet with two-person sign-off (PF intra-op count). */
export function CountSheet({ caseId, writable }: { caseId: string; writable: boolean }) {
  const { t, i18n } = useTranslation();
  const counts = useCounts(caseId);
  if (counts.isPending) return <Skeleton className="h-32" />;
  if (counts.isError)
    return <ErrorState error={counts.error} onRetry={() => void counts.refetch()} />;
  const sheet = counts.data;
  const locked = !writable || sheet.signOff !== null;
  return (
    <div className="space-y-3" data-testid="count-sheet">
      <ProvisionalNote assumption="C-50" />
      <div className="overflow-x-auto">
        <Table>
          <THead>
            <Tr>
              <Th>{t('clinical.counts.itemType')}</Th>
              <Th>{t('clinical.counts.initial')}</Th>
              <Th>{t('clinical.counts.added')}</Th>
              <Th>{t('clinical.counts.expected')}</Th>
              <Th>{t('clinical.counts.closing')}</Th>
              <Th>{t('clinical.counts.final')}</Th>
              <Th>
                <span className="sr-only">{t('clinical.counts.state')}</span>
              </Th>
            </Tr>
          </THead>
          <TBody>
            {sheet.lines.map((l) => (
              <LineRow key={`${l.id}-${l.rowVersion}`} caseId={caseId} line={l} locked={locked} />
            ))}
          </TBody>
        </Table>
      </div>
      {!locked ? <AddLine caseId={caseId} /> : null}
      <p className="text-sm">
        {sheet.reconciled ? (
          <Badge tone="success">{t('clinical.counts.reconciled')}</Badge>
        ) : (
          <Badge tone="warning">{t('clinical.counts.notReconciled')}</Badge>
        )}
      </p>
      {sheet.signOff ? (
        <InlineAlert
          tone={sheet.signOff.discrepancy ? 'warning' : 'success'}
          title={t('clinical.counts.signedOff')}
        >
          <p>
            {t('clinical.counts.signedOffBy', {
              counted:
                i18n.language === 'en'
                  ? sheet.signOff.countedByNameEn
                  : sheet.signOff.countedByNameAr,
              verified:
                i18n.language === 'en'
                  ? sheet.signOff.verifiedByNameEn
                  : sheet.signOff.verifiedByNameAr,
              at: formatDateTime(sheet.signOff.signedAt, i18n.language),
            })}
          </p>
          {sheet.signOff.overrideReason ? <p>{sheet.signOff.overrideReason}</p> : null}
        </InlineAlert>
      ) : writable ? (
        <SignOff caseId={caseId} sheet={sheet} />
      ) : null}
    </div>
  );
}
