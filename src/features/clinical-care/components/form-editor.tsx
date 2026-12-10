import { Printer, Save } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import {
  KeepOnDeviceButton,
  OfflineCaptureNotice,
} from '@/components/feedback/offline-capture-notice';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { Schemas } from '@/lib/api/schema';
import { usePermission } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { canonicalJson } from '@/lib/clinical/canonical-hash';
import { formatDateTime } from '@/lib/dates/format';
import { useOfflineCommand } from '@/lib/offline/use-offline-command';
import { saveFormDraft } from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';
import { useClinicalCommand } from '../hooks/use-clinical-command';
import { FORM_TONE, labelOf } from '../utils/display';
import { readUiSchema, requiredFields, scoreTotal, validatePayload } from '../utils/form-template';
import { TemplateField } from './form-fields';
import { ProvisionalNote } from './provisional-note';
import { FormPrint } from './form-print';
import { FormAuditTrail, SignedDocumentPanel } from './form-record';
import { SignPanel } from './sign-panel';

/**
 * Structured form renderer for a versioned template. Drafts are editable; the first signature
 * locks the content, and every signature is bound to the SHA-256 of the saved payload.
 */
export function FormEditor({
  form,
  template,
  writable,
}: {
  form: Schemas['FormInstance'];
  template: Schemas['FormTemplate'];
  writable: boolean;
}) {
  const { t, i18n } = useTranslation();
  const canWrite = usePermission(PERMISSIONS.formWrite) && writable;
  const ui = useMemo(() => readUiSchema(template), [template]);
  const required = useMemo(() => requiredFields(template), [template]);
  const [payload, setPayload] = useState<Record<string, unknown>>(form.payload);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [printing, setPrinting] = useState(false);
  const editable = canWrite && form.status === 'draft';
  const dirty = canonicalJson(payload) !== canonicalJson(form.payload);
  const save = useClinicalCommand({
    run: (body: Schemas['FormDraftSave'], key) => saveFormDraft(form.id, body, key),
    invalidate: [clinicalKeys.form(form.id), [...clinicalKeys.all, 'forms']],
  });
  const offline = useOfflineCommand('form', { formId: form.id }, save);
  const savedErrors = validatePayload(template.code, template.version, form.payload);
  const complete = Object.keys(savedErrors).length === 0;
  const body = i18n.language === 'en' ? template.bodyEn : template.bodyAr;

  return (
    <div className="space-y-4 print:space-y-2" data-testid="form-editor">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-bold">
          {labelOf({ labelAr: form.titleAr, labelEn: form.titleEn }, i18n.language)}
        </h2>
        <Badge tone={FORM_TONE[form.status]}>{t(`clinical.forms.status.${form.status}`)}</Badge>
        <span className="text-xs text-slate-500" dir="ltr">
          {form.templateCode} v{form.templateVersion}
        </span>
        <Button
          size="sm"
          variant="ghost"
          className="ms-auto print:hidden"
          onClick={() => setPrinting(true)}
          data-testid="open-form-print"
        >
          <Printer aria-hidden="true" />
          {t('clinical.forms.print')}
        </Button>
      </div>
      {body ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm whitespace-pre-wrap">
          {body}
          <div className="mt-2">
            <ProvisionalNote assumption="C-60" />
          </div>
        </div>
      ) : null}
      {ui.sections.map((section) => (
        <section key={section.titleEn} className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-700">
            {i18n.language === 'en' ? section.titleEn : section.titleAr}
          </h3>
          <div className="grid gap-3 md:grid-cols-2">
            {section.fields.map((name) => {
              const def = ui.fields[name];
              if (!def) return null;
              return (
                <TemplateField
                  key={name}
                  name={name}
                  def={def}
                  value={payload[name]}
                  required={required.includes(name)}
                  error={errors[name]}
                  disabled={!editable}
                  onChange={(v) => {
                    setPayload((p) => {
                      const rest = Object.fromEntries(
                        Object.entries(p).filter(([k]) => k !== name),
                      );
                      return v === undefined ? rest : { ...rest, [name]: v };
                    });
                    setErrors((e) =>
                      Object.fromEntries(Object.entries(e).filter(([k]) => k !== name)),
                    );
                  }}
                />
              );
            })}
          </div>
        </section>
      ))}
      {ui.scores.map((score) => {
        const total = scoreTotal(score, payload);
        return (
          <p key={score.id} className="text-sm" data-testid={`score-${score.id}`}>
            <span className="font-semibold">{labelOf(score, i18n.language)}:</span>{' '}
            <span dir="ltr">{total === null ? '—' : `${total} / ${score.max}`}</span>
          </p>
        );
      })}
      {editable ? (
        <div className="flex flex-wrap items-center justify-end gap-2 print:hidden">
          <OfflineCaptureNotice
            online={offline.online}
            kept={offline.kept}
            keepError={offline.keepError}
          />
          <MutationOutcomeAlert
            outcome={save.outcome}
            onVerify={() => void save.verify()}
            uncertainAction={
              offline.canKeepUncertain ? (
                <KeepOnDeviceButton onKeep={() => void offline.keepUncertain()} />
              ) : null
            }
          />
          {dirty ? (
            <span className="text-xs text-amber-700">{t('clinical.forms.unsaved')}</span>
          ) : null}
          <Button
            variant="secondary"
            disabled={!dirty || save.isPending || save.isBlocked}
            onClick={() => void offline.submit({ payload, rowVersion: form.rowVersion })}
          >
            <Save aria-hidden="true" />
            {save.isPending ? t('common.states.saving') : t('clinical.forms.saveDraft')}
          </Button>
          <Button
            variant="ghost"
            onClick={() => setErrors(validatePayload(template.code, template.version, payload))}
          >
            {t('clinical.forms.check')}
          </Button>
        </div>
      ) : null}
      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-700">{t('clinical.forms.signatures')}</h3>
        {form.signatures.length === 0 ? (
          <p className="text-sm text-slate-500">{t('clinical.forms.noSignatures')}</p>
        ) : null}
        <ul className="grid gap-2 sm:grid-cols-2">
          {form.signatures.map((s) => (
            <li
              key={s.id}
              className="rounded-md border border-slate-200 p-2 text-sm"
              data-testid="signature"
            >
              <p className="font-semibold">
                {t(`clinical.forms.signers.${s.signerRole}`)}: {s.signerName}
                {s.signerRelation ? ` (${s.signerRelation})` : ''}
              </p>
              <img
                src={s.signatureImage}
                alt={t('clinical.forms.signatureOf', { name: s.signerName })}
                className="h-16 bg-white"
              />
              <p className="text-xs text-slate-500">
                {formatDateTime(s.signedAt, i18n.language)} ·{' '}
                <span dir="ltr" className="font-mono">
                  {s.payloadHash.slice(0, 12)}…
                </span>
              </p>
            </li>
          ))}
        </ul>
        {canWrite && (form.status === 'draft' || form.status === 'partially_signed') ? (
          dirty ? (
            <InlineAlert tone="warning" title={t('clinical.forms.saveBeforeSign')} />
          ) : !complete ? (
            <InlineAlert tone="warning" title={t('clinical.forms.incomplete')}>
              <Button size="sm" variant="secondary" onClick={() => setErrors(savedErrors)}>
                {t('clinical.forms.showMissing')}
              </Button>
            </InlineAlert>
          ) : (
            <SignPanel form={form} template={template} />
          )
        ) : null}
      </section>
      <SignedDocumentPanel form={form} />
      {printing ? (
        <FormPrint form={form} template={template} onClose={() => setPrinting(false)} />
      ) : null}
      <FormAuditTrail form={form} />
    </div>
  );
}
