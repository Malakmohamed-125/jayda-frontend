import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { FormField } from '@/components/forms/form-field';
import { SubmitButton } from '@/components/forms/submit-readiness';
import { formReadiness } from '@/components/forms/use-form-readiness';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { PatientPicker } from '@/features/patient-access/public';
import type { Schemas } from '@/lib/api/schema';
import { fromHospitalLocal } from '@/lib/dates/hospital-time';
import { createCase } from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';
import { useClinicalCommand } from '../hooks/use-clinical-command';
import { useClinicalReference } from '../hooks/use-clinical-queries';
import { bi } from '../utils/display';
import { useFieldErrorText } from '../utils/form-errors';

type Role = Schemas['CaseRole'];
const ROLES: Role[] = [
  'surgeon',
  'assistant',
  'anesthetist',
  'anesthesia_assistant',
  'circulating_nurse',
  'scrub_nurse',
  'pediatrician',
];
const STAFF_ROLE: Record<Role, Schemas['StaffMember']['roles'][number][]> = {
  surgeon: ['surgeon'],
  assistant: ['surgeon', 'doctor'],
  anesthetist: ['anesthetist'],
  anesthesia_assistant: ['anesthetist', 'nurse', 'or_nurse'],
  circulating_nurse: ['or_nurse', 'nurse'],
  scrub_nurse: ['or_nurse', 'nurse'],
  pediatrician: ['pediatrician'],
};

/** Register a surgical case manually (OR scheduling is DEP; FAP B2 case register). */
export function NewCaseDialog({
  date,
  room,
  onClose,
}: {
  date: string;
  room: number;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const errorText = useFieldErrorText();
  const reference = useClinicalReference();
  const staff = reference.data?.staff ?? [];
  const [patientId, setPatientId] = useState<string | null>(null);
  const [procedureText, setProcedure] = useState('');
  const [orRoom, setRoom] = useState(room);
  const [plannedStart, setStart] = useState(`${date}T09:00`);
  const [complexity, setComplexity] = useState<'' | 'minor' | 'intermediate' | 'major'>('');
  const [anesthesiaType, setAnesthesia] = useState<
    '' | NonNullable<Schemas['CaseCreate']['anesthesiaType']>
  >('');
  const [asa, setAsa] = useState('');
  const [team, setTeam] = useState<{ staffId: string; role: Role }[]>([
    { staffId: '', role: 'surgeon' },
  ]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const command = useClinicalCommand({
    run: (body: Schemas['CaseCreate'], key) => createCase(body, key),
    invalidate: [clinicalKeys.cases()],
    onDone: (data) => {
      const id =
        typeof data === 'string' ? data : data && typeof data === 'object' ? data.id : null;
      if (id) void navigate(`/clinical/surgery/${id}`);
      else onClose();
    },
  });
  const findErrors = () => {
    const next: Record<string, string> = {};
    if (!patientId) next.patientId = 'required';
    if (procedureText.trim().length < 3)
      next.procedureText = procedureText.trim() ? 'too_short' : 'required';
    const start = fromHospitalLocal(plannedStart);
    if (!start) next.plannedStart = 'invalid_format';
    const a = asa === '' ? null : Number(asa);
    if (a !== null && (!Number.isInteger(a) || a < 1 || a > 6)) next.asaClass = 'out_of_range';
    const members = team.filter((m) => m.staffId);
    if (!members.some((m) => m.role === 'surgeon')) next.team = 'required';
    return next;
  };
  const readiness = formReadiness(findErrors());
  return (
    <Dialog open onOpenChange={(o) => !o && !command.isPending && onClose()}>
      <DialogContent title={t('clinical.surgery.newCase')} className="max-w-2xl">
        <form
          noValidate
          className="space-y-3"
          data-testid="new-case-form"
          onSubmit={(e) => {
            e.preventDefault();
            const start = fromHospitalLocal(plannedStart);
            const a = asa === '' ? null : Number(asa);
            const members = team.filter((m) => m.staffId);
            const next = findErrors();
            setErrors(next);
            if (Object.keys(next).length || !patientId || !start) return;
            void command
              .submit({
                patientId,
                procedureText: procedureText.trim(),
                orRoom,
                plannedStart: start,
                complexity: complexity || null,
                anesthesiaType: anesthesiaType || null,
                asaClass: a,
                team: members,
              })
              .then((r) => {
                if (r.status === 'rejected')
                  setErrors(Object.fromEntries(r.error.fieldErrors.map((f) => [f.field, f.code])));
              });
          }}
        >
          <PatientPicker
            patientId={patientId}
            onChange={setPatientId}
            labels={{
              label: t('clinical.surgery.patient'),
              placeholder: t('clinical.surgery.patientPlaceholder'),
              noResults: t('clinical.surgery.noPatients'),
              change: t('clinical.common.change'),
              notActive: t('clinical.surgery.patientNotActive'),
            }}
          />
          {errors.patientId ? (
            <p className="text-xs text-red-700">{errorText(errors.patientId)}</p>
          ) : null}
          <FormField
            label={t('clinical.surgery.procedure')}
            required
            error={errorText(errors.procedureText)}
          >
            <Input
              value={procedureText}
              maxLength={300}
              onChange={(e) => setProcedure(e.target.value)}
            />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label={t('clinical.surgery.room')}>
              <NativeSelect
                value={String(orRoom)}
                onChange={(e) => setRoom(Number(e.target.value))}
              >
                {(reference.data?.orRooms ?? [1, 2, 3, 4]).map((r) => (
                  <option key={r} value={r}>
                    {t('clinical.surgery.roomN', { n: r })}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField
              label={t('clinical.surgery.plannedStart')}
              required
              error={errorText(errors.plannedStart)}
            >
              <Input
                type="datetime-local"
                value={plannedStart}
                onChange={(e) => setStart(e.target.value)}
              />
            </FormField>
            <FormField label={t('clinical.surgery.asa')} error={errorText(errors.asaClass)}>
              <NativeSelect value={asa} onChange={(e) => setAsa(e.target.value)}>
                <option value="">—</option>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label={t('clinical.surgery.complexity')}>
              <NativeSelect
                value={complexity}
                onChange={(e) => setComplexity(e.target.value as typeof complexity)}
              >
                <option value="">—</option>
                {(['minor', 'intermediate', 'major'] as const).map((c) => (
                  <option key={c} value={c}>
                    {t(`clinical.surgery.complexities.${c}`)}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label={t('clinical.surgery.anesthesia')}>
              <NativeSelect
                value={anesthesiaType}
                onChange={(e) => setAnesthesia(e.target.value as typeof anesthesiaType)}
              >
                <option value="">—</option>
                {(['general', 'spinal', 'epidural', 'regional', 'local', 'sedation'] as const).map(
                  (a) => (
                    <option key={a} value={a}>
                      {t(`clinical.surgery.anesthesiaTypes.${a}`)}
                    </option>
                  ),
                )}
              </NativeSelect>
            </FormField>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">{t('clinical.surgery.team')}</legend>
            {team.map((m, i) => (
              <div key={i} className="flex gap-2">
                <NativeSelect
                  aria-label={t('clinical.surgery.role')}
                  className="w-48"
                  value={m.role}
                  onChange={(e) =>
                    setTeam((list) =>
                      list.map((x, j) =>
                        j === i ? { role: e.target.value as Role, staffId: '' } : x,
                      ),
                    )
                  }
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {t(`clinical.surgery.roles.${r}`)}
                    </option>
                  ))}
                </NativeSelect>
                <NativeSelect
                  aria-label={t('clinical.surgery.staff')}
                  value={m.staffId}
                  onChange={(e) =>
                    setTeam((list) =>
                      list.map((x, j) => (j === i ? { ...x, staffId: e.target.value } : x)),
                    )
                  }
                >
                  <option value="">{t('clinical.common.select')}</option>
                  {staff
                    .filter((s) => s.roles.some((r) => STAFF_ROLE[m.role].includes(r)))
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {bi(s, i18n.language)}
                      </option>
                    ))}
                </NativeSelect>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={t('common.actions.remove')}
                  onClick={() => setTeam((list) => list.filter((_, j) => j !== i))}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              size="sm"
              variant="soft"
              onClick={() => setTeam((list) => [...list, { staffId: '', role: 'assistant' }])}
            >
              <Plus aria-hidden="true" />
              {t('clinical.surgery.addMember')}
            </Button>
            {errors.team ? (
              <p className="text-xs text-red-700">{t('clinical.surgery.surgeonRequired')}</p>
            ) : null}
          </fieldset>
          <MutationOutcomeAlert
            outcome={command.outcome}
            onVerify={() => void command.verify()}
            hideKinds={['validation']}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              {t('common.actions.cancel')}
            </Button>
            <SubmitButton
              {...readiness}
              pending={command.isPending}
              pendingLabel={t('common.states.saving')}
              disabled={command.isPending || command.isBlocked}
            >
              {t('clinical.surgery.create')}
            </SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
