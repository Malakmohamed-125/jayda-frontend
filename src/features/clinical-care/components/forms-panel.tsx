import { FilePlus2, FileText } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import type { Schemas } from '@/lib/api/schema';
import { usePermission } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatDateTime } from '@/lib/dates/format';
import { createForm } from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';
import { useClinicalCommand } from '../hooks/use-clinical-command';
import { useForm, useForms, useFormTemplates } from '../hooks/use-clinical-queries';
import { FORM_TONE } from '../utils/display';
import { FormEditor } from './form-editor';

interface Scope {
  patientId: string;
  encounterId?: string;
  caseId?: string;
}

function OpenForm({
  formId,
  templates,
  writable,
}: {
  formId: string;
  templates: Schemas['FormTemplate'][];
  writable: boolean;
}) {
  const form = useForm(formId);
  if (form.isPending) return <Skeleton className="h-64" />;
  if (form.isError) return <ErrorState error={form.error} onRetry={() => void form.refetch()} />;
  const template = templates.find(
    (x) => x.code === form.data.templateCode && x.version === form.data.templateVersion,
  );
  if (!template) return <ErrorState error={new Error('template')} />;
  return (
    <FormEditor
      key={`${form.data.id}-${form.data.rowVersion}`}
      form={form.data}
      template={template}
      writable={writable}
    />
  );
}

/** Consent, peri-operative and admission forms for an encounter or a surgical case. */
export function FormsPanel({ scope, writable }: { scope: Scope; writable: boolean }) {
  const { t, i18n } = useTranslation();
  const canWrite = usePermission(PERMISSIONS.formWrite) && writable;
  const templates = useFormTemplates();
  const listScope = scope.caseId ? { caseId: scope.caseId } : { encounterId: scope.encounterId };
  const forms = useForms(listScope);
  const [selected, setSelected] = useState<string | null>(null);
  const [templateCode, setTemplateCode] = useState('');
  const context = scope.caseId ? 'case' : 'encounter';
  const available = (templates.data ?? []).filter((x) => (x.context ?? 'encounter') === context);
  const create = useClinicalCommand({
    run: (
      vars: {
        template: Schemas['FormTemplate'];
        amendsFormId?: string;
        payload?: Record<string, unknown>;
      },
      key,
    ) =>
      createForm(
        {
          templateCode: vars.template.code,
          templateVersion: vars.template.version,
          patientId: scope.patientId,
          encounterId: scope.caseId ? null : (scope.encounterId ?? null),
          caseId: scope.caseId ?? null,
          payload: vars.payload ?? {},
          amendsFormId: vars.amendsFormId ?? null,
        },
        key,
      ),
    invalidate: [[...clinicalKeys.all, 'forms']],
    onDone: (data) => {
      if (data && typeof data === 'object' && 'id' in data) setSelected(data.id);
      else if (typeof data === 'string') setSelected(data);
      setTemplateCode('');
    },
  });
  const list = [...(forms.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const current = list.find((f) => f.id === selected);
  return (
    <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
      <Card className="print:hidden">
        <CardHeader>
          <CardTitle>{t('clinical.forms.title')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {canWrite ? (
            <div className="space-y-2" data-testid="new-form">
              <NativeSelect
                aria-label={t('clinical.forms.template')}
                value={templateCode}
                onChange={(e) => setTemplateCode(e.target.value)}
              >
                <option value="">{t('clinical.forms.chooseTemplate')}</option>
                {available.map((x) => (
                  <option key={`${x.code}-${x.version}`} value={x.code}>
                    {i18n.language === 'en' ? x.titleEn : x.titleAr}
                  </option>
                ))}
              </NativeSelect>
              <Button
                className="w-full"
                disabled={!templateCode || create.isPending || create.isBlocked}
                onClick={() => {
                  const template = available.find((x) => x.code === templateCode);
                  if (template) void create.submit({ template });
                }}
              >
                <FilePlus2 aria-hidden="true" />
                {t('clinical.forms.start')}
              </Button>
              <MutationOutcomeAlert
                outcome={create.outcome}
                onVerify={() => void create.verify()}
              />
            </div>
          ) : null}
          {forms.isPending || templates.isPending ? (
            <Skeleton className="h-24" />
          ) : forms.isError ? (
            <ErrorState error={forms.error} onRetry={() => void forms.refetch()} />
          ) : list.length === 0 ? (
            <EmptyState title={t('clinical.forms.empty')} />
          ) : (
            <ul className="space-y-1" data-testid="form-list">
              {list.map((f) => (
                <li key={f.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(f.id)}
                    aria-current={f.id === selected ? 'true' : undefined}
                    className={`flex w-full flex-col items-start gap-1 rounded-md px-2 py-2 text-start text-sm hover:bg-slate-50 ${f.id === selected ? 'bg-sky-50' : ''}`}
                  >
                    <span className="flex items-center gap-1 font-medium">
                      <FileText aria-hidden="true" className="size-4 text-slate-400" />
                      {i18n.language === 'en' ? f.titleEn : f.titleAr}
                    </span>
                    <span className="flex items-center gap-2 text-xs text-slate-500">
                      <Badge tone={FORM_TONE[f.status]}>
                        {t(`clinical.forms.status.${f.status}`)}
                      </Badge>
                      {formatDateTime(f.createdAt, i18n.language)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardContent className="pt-6">
          {selected && templates.data ? (
            <>
              <OpenForm formId={selected} templates={templates.data} writable={writable} />
              {canWrite && current?.status === 'signed' ? (
                <div className="mt-4 flex justify-end print:hidden">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      const template = templates.data.find(
                        (x) =>
                          x.code === current.templateCode && x.version === current.templateVersion,
                      );
                      if (template)
                        void create.submit({
                          template,
                          amendsFormId: current.id,
                          payload: current.payload,
                        });
                    }}
                  >
                    {t('clinical.forms.amend')}
                  </Button>
                </div>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-slate-500">{t('clinical.forms.selectHint')}</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
