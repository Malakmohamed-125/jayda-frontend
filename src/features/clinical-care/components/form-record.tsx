import { useQueryClient } from '@tanstack/react-query';
import { Download, FileCheck2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { Button } from '@/components/ui/button';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/table';
import type { Schemas } from '@/lib/api/schema';
import { formatDateTime } from '@/lib/dates/format';
import { getSignedFormDocument } from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';

/** Saves a blob as a file through a temporary link. */
function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * The archived PDF of a signed form and its audit record (requirement 7, 10 Dec).
 * The PDF is rendered by the document service after the last signature.
 */
export function SignedDocumentPanel({ form }: { form: Schemas['FormInstance'] }) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');
  if (form.status !== 'signed' && form.status !== 'superseded') return null;
  const doc = form.signedDocument;
  const download = async () => {
    setState('loading');
    try {
      const blob = await getSignedFormDocument(form.id);
      saveBlob(blob, doc?.fileName ?? `${form.templateCode}-${form.id}.pdf`);
      setState('idle');
      void queryClient.invalidateQueries({ queryKey: clinicalKeys.form(form.id) });
    } catch {
      setState('error');
    }
  };
  return (
    <section className="space-y-2 rounded-md border border-slate-200 p-3" data-testid="signed-pdf">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700">
        <FileCheck2 aria-hidden="true" className="size-4 text-teal-700" />
        {t('clinical.forms.document.title')}
      </h3>
      {doc ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
          <dt className="text-slate-500">{t('clinical.forms.document.file')}</dt>
          <dd dir="ltr" className="font-mono" data-testid="signed-pdf-name">
            {doc.fileName} · {Math.max(1, Math.round(doc.sizeBytes / 1024))} KB
          </dd>
          <dt className="text-slate-500">{t('clinical.forms.document.archivedAt')}</dt>
          <dd>{formatDateTime(doc.archivedAt, i18n.language)}</dd>
          <dt className="text-slate-500">SHA-256</dt>
          <dd dir="ltr" className="font-mono break-all" data-testid="signed-pdf-sha">
            {doc.sha256}
          </dd>
        </dl>
      ) : (
        <p className="text-xs text-slate-600">{t('clinical.forms.document.pending')}</p>
      )}
      {state === 'error' ? (
        <InlineAlert tone="danger" title={t('clinical.forms.document.failed')} />
      ) : null}
      <Button
        size="sm"
        variant="secondary"
        className="print:hidden"
        disabled={state === 'loading'}
        onClick={() => void download()}
        data-testid="download-signed-pdf"
      >
        <Download aria-hidden="true" />
        {state === 'loading' ? t('common.states.loading') : t('clinical.forms.document.download')}
      </Button>
      <p className="text-xs text-slate-500">{t('clinical.forms.document.simulated')}</p>
    </section>
  );
}

export function FormAuditTrail({ form }: { form: Schemas['FormInstance'] }) {
  const { t, i18n } = useTranslation();
  const entries = form.audit ?? [];
  if (entries.length === 0) return null;
  return (
    <section className="space-y-2" data-testid="form-audit">
      <h3 className="text-sm font-semibold text-slate-700">{t('clinical.forms.audit.title')}</h3>
      <div className="overflow-x-auto">
        <Table>
          <THead>
            <Tr>
              <Th>{t('clinical.forms.audit.at')}</Th>
              <Th>{t('clinical.forms.audit.action')}</Th>
              <Th>{t('clinical.forms.audit.by')}</Th>
              <Th>{t('clinical.forms.audit.detail')}</Th>
            </Tr>
          </THead>
          <TBody>
            {entries.map((a, i) => (
              <Tr key={`${a.at}-${String(i)}`}>
                <Td>{formatDateTime(a.at, i18n.language)}</Td>
                <Td>{t(`clinical.forms.audit.actions.${a.action}`)}</Td>
                <Td>{i18n.language === 'en' ? a.byNameEn : a.byNameAr}</Td>
                <Td className="text-xs break-all">{a.detail ?? '—'}</Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      </div>
    </section>
  );
}
