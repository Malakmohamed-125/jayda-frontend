import { PenLine } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { FormField } from '@/components/forms/form-field';
import { SubmitButton } from '@/components/forms/submit-readiness';
import { formReadiness } from '@/components/forms/use-form-readiness';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import type { Schemas } from '@/lib/api/schema';
import { payloadHash } from '@/lib/clinical/canonical-hash';
import { signForm } from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';
import { useClinicalCommand } from '../hooks/use-clinical-command';
import { useFieldErrorText } from '../utils/form-errors';
import { SignaturePad } from './signature-pad';

type Role = Schemas['SignerRole'];

/** Adds one signature. A relative may sign in place of the patient (provisional C-60). */
export function SignPanel({
  form,
  template,
}: {
  form: Schemas['FormInstance'];
  template: Schemas['FormTemplate'];
}) {
  const { t } = useTranslation();
  const errorText = useFieldErrorText();
  const signed = new Set(form.signatures.map((s) => s.signerRole));
  const patientCovered = signed.has('patient') || signed.has('relative');
  const missing = template.requiredSigners.filter(
    (r) => !(r === 'patient' ? patientCovered : signed.has(r)),
  );
  const choices: Role[] = missing.flatMap((r) =>
    r === 'patient' ? (['patient', 'relative'] as Role[]) : [r],
  );
  const [role, setRole] = useState<Role | ''>(choices[0] ?? '');
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const command = useClinicalCommand({
    run: async (vars: { role: Role }, key) =>
      signForm(
        form.id,
        {
          signerRole: vars.role,
          signerName: name.trim(),
          signerRelation: vars.role === 'relative' ? relation.trim() : null,
          signatureImage: image ?? '',
          payloadHash: await payloadHash(form.payload),
          rowVersion: form.rowVersion,
        },
        key,
      ),
    invalidate: [clinicalKeys.form(form.id), [...clinicalKeys.all, 'forms']],
    onDone: () => {
      setName('');
      setRelation('');
      setImage(null);
    },
  });
  if (choices.length === 0) return null;
  const current = choices.includes(role as Role) ? (role as Role) : choices[0];
  const findErrors = () => {
    const next: Record<string, string> = {};
    if (name.trim().length < 2) next.signerName = 'required';
    if (current === 'relative' && relation.trim().length === 0) next.signerRelation = 'required';
    if (!image) next.signatureImage = 'required';
    return next;
  };
  const readiness = formReadiness(findErrors());
  return (
    <form
      noValidate
      className="space-y-3 rounded-lg border border-slate-200 p-3 print:hidden"
      data-testid="sign-panel"
      onSubmit={(e) => {
        e.preventDefault();
        const next = findErrors();
        setErrors(next);
        if (Object.keys(next).length || !current) return;
        void command.submit({ role: current });
      }}
    >
      <p className="flex items-center gap-1 text-sm font-semibold">
        <PenLine aria-hidden="true" className="size-4" />
        {t('clinical.forms.addSignature')}
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <FormField label={t('clinical.forms.signerRole')}>
          <NativeSelect value={current} onChange={(e) => setRole(e.target.value as Role)}>
            {choices.map((r) => (
              <option key={r} value={r}>
                {t(`clinical.forms.signers.${r}`)}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField
          label={t('clinical.forms.signerName')}
          required
          error={errorText(errors.signerName)}
        >
          <Input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
        </FormField>
        {current === 'relative' ? (
          <FormField
            label={t('clinical.forms.signerRelation')}
            required
            error={errorText(errors.signerRelation)}
          >
            <Input value={relation} maxLength={60} onChange={(e) => setRelation(e.target.value)} />
          </FormField>
        ) : null}
      </div>
      <SignaturePad onChange={setImage} />
      {errors.signatureImage ? (
        <p className="text-xs text-red-700">{t('clinical.forms.signatureRequired')}</p>
      ) : null}
      <p className="text-xs text-slate-500">{t('clinical.forms.simulatedSignature')}</p>
      <MutationOutcomeAlert
        outcome={command.outcome}
        onVerify={() => void command.verify()}
        hideKinds={['validation']}
      />
      <div className="flex justify-end">
        <SubmitButton
          {...readiness}
          pending={command.isPending}
          pendingLabel={t('common.states.saving')}
          disabled={command.isPending || command.isBlocked}
        >
          {t('clinical.forms.sign')}
        </SubmitButton>
      </div>
    </form>
  );
}
