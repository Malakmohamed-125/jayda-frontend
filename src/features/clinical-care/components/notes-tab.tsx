import { zodResolver } from '@hookform/resolvers/zod';
import { FilePenLine, FileX2 } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { FormField } from '@/components/forms/form-field';
import { SubmitButton } from '@/components/forms/submit-readiness';
import { formReadiness, useFormReadiness } from '@/components/forms/use-form-readiness';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import type { Schemas } from '@/lib/api/schema';
import { usePermission, useSession } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatDateTime } from '@/lib/dates/format';
import { amendNote, createNote, markNoteEnteredInError } from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';
import { useClinicalCommand } from '../hooks/use-clinical-command';
import { useNotes } from '../hooks/use-clinical-queries';
import { bi } from '../utils/display';
import { useFieldErrorText } from '../utils/form-errors';
import { ReasonDialog } from './reason-dialog';

type Note = Schemas['ClinicalNote'];
const noteSchema = z.object({
  noteType: z.enum(['doctor', 'nursing', 'consult', 'preop']),
  body: z.string().trim().min(1, 'required').max(8000, 'too_long'),
  remarks: z.string().trim().max(500, 'too_long'),
});
type NoteValues = z.infer<typeof noteSchema>;

function NewNoteForm({ encounterId }: { encounterId: string }) {
  const { t } = useTranslation();
  const errorText = useFieldErrorText();
  const canDoctor = usePermission(PERMISSIONS.doctorNoteWrite);
  const canNurse = usePermission(PERMISSIONS.nursingWrite);
  const types = [
    ...(canDoctor ? (['doctor', 'consult', 'preop'] as const) : []),
    ...(canNurse ? (['nursing'] as const) : []),
  ];
  const form = useForm<NoteValues>({
    resolver: zodResolver(noteSchema),
    defaultValues: { noteType: types[0] ?? 'doctor', body: '', remarks: '' },
  });
  const command = useClinicalCommand({
    run: (v: NoteValues, key) =>
      createNote(
        encounterId,
        { noteType: v.noteType, body: v.body, remarks: v.remarks || null },
        key,
      ),
    invalidate: [clinicalKeys.notes(encounterId)],
    onDone: () => {
      form.reset({ noteType: form.getValues('noteType'), body: '', remarks: '' });
    },
  });
  const noteType = useWatch({ control: form.control, name: 'noteType' });
  const readiness = useFormReadiness(noteSchema, form.control);
  if (types.length === 0) return null;
  return (
    <form
      className="space-y-3"
      noValidate
      onSubmit={form.handleSubmit((v) => void command.submit(v))}
      data-testid="new-note-form"
    >
      <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
        <FormField label={t('clinical.notes.type')}>
          <NativeSelect {...form.register('noteType')}>
            {types.map((type) => (
              <option key={type} value={type}>
                {t(`clinical.notes.types.${type}`)}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField
          label={t('clinical.notes.body')}
          required
          error={errorText(form.formState.errors.body?.message)}
        >
          <Textarea rows={4} {...form.register('body')} />
        </FormField>
      </div>
      {noteType === 'nursing' ? (
        <FormField
          label={t('clinical.notes.remarks')}
          hint={t('clinical.notes.remarksHint')}
          error={errorText(form.formState.errors.remarks?.message)}
        >
          <Textarea rows={2} {...form.register('remarks')} />
        </FormField>
      ) : null}
      <MutationOutcomeAlert outcome={command.outcome} onVerify={() => void command.verify()} />
      <div className="flex justify-end">
        <SubmitButton
          {...readiness}
          pending={command.isPending}
          pendingLabel={t('common.states.saving')}
          disabled={command.isPending || command.isBlocked}
        >
          {t('clinical.notes.add')}
        </SubmitButton>
      </div>
    </form>
  );
}

function AmendDialog({ note, onClose }: { note: Note; onClose: () => void }) {
  const { t } = useTranslation();
  const [body, setBody] = useState(note.body);
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const command = useClinicalCommand({
    run: (v: { body: string; reason: string }, key) => amendNote(note.id, v, key),
    invalidate: [clinicalKeys.notes(note.encounterId)],
    onDone: onClose,
  });
  const bodyError = touched && body.trim().length === 0;
  const reasonError = touched && reason.trim().length < 3;
  const readiness = formReadiness({
    ...(body.trim().length === 0 ? { body: 'required' } : {}),
    ...(reason.trim().length < 3 ? { reason: 'required' } : {}),
  });
  return (
    <Dialog open onOpenChange={(open) => !open && !command.isPending && onClose()}>
      <DialogContent
        title={t('clinical.notes.amendTitle')}
        description={t('clinical.notes.amendDescription')}
      >
        <form
          className="space-y-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setTouched(true);
            if (body.trim().length === 0 || reason.trim().length < 3) return;
            void command.submit({ body: body.trim(), reason: reason.trim() });
          }}
        >
          <FormField
            label={t('clinical.notes.body')}
            required
            error={bodyError ? t('errors.field.required') : undefined}
          >
            <Textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} />
          </FormField>
          <FormField
            label={t('clinical.common.reason')}
            required
            error={reasonError ? t('clinical.common.reasonRequired') : undefined}
          >
            <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          </FormField>
          <MutationOutcomeAlert outcome={command.outcome} onVerify={() => void command.verify()} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              {t('common.actions.close')}
            </Button>
            <SubmitButton
              {...readiness}
              pending={command.isPending}
              pendingLabel={t('common.states.saving')}
              disabled={command.isPending || command.isBlocked}
            >
              {t('clinical.notes.saveAmendment')}
            </SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ErrorMarkDialog({ note, onClose }: { note: Note; onClose: () => void }) {
  const { t } = useTranslation();
  const command = useClinicalCommand({
    run: (reason: string, key) => markNoteEnteredInError(note.id, reason, key),
    invalidate: [clinicalKeys.notes(note.encounterId)],
  });
  return (
    <ReasonDialog
      title={t('clinical.notes.errorTitle')}
      description={t('clinical.notes.errorDescription')}
      label={t('clinical.common.reason')}
      submitLabel={t('clinical.notes.markError')}
      destructive
      command={command}
      onClose={onClose}
    />
  );
}

function NoteItem({ note, editable }: { note: Note; editable: boolean }) {
  const { t, i18n } = useTranslation();
  const [dialog, setDialog] = useState<'amend' | 'error' | null>(null);
  const struck = note.status !== 'current';
  return (
    <li className="space-y-1 py-3" data-testid="note-item">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge tone={note.noteType === 'nursing' ? 'info' : 'primary'}>
          {t(`clinical.notes.types.${note.noteType}`)}
        </Badge>
        <span className="font-semibold">
          {bi({ nameAr: note.authorNameAr, nameEn: note.authorNameEn }, i18n.language)}
        </span>
        <span className="text-slate-500">{formatDateTime(note.notedAt, i18n.language)}</span>
        {note.amendsNoteId ? <Badge tone="warning">{t('clinical.notes.amendment')}</Badge> : null}
        {note.status === 'amended' ? (
          <Badge tone="neutral">{t('clinical.notes.statusAmended')}</Badge>
        ) : null}
        {note.status === 'entered_in_error' ? (
          <Badge tone="danger">{t('clinical.notes.statusError')}</Badge>
        ) : null}
        {editable && !struck ? (
          <span className="ms-auto flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => setDialog('amend')}>
              <FilePenLine aria-hidden="true" />
              {t('clinical.notes.amend')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setDialog('error')}>
              <FileX2 aria-hidden="true" />
              {t('clinical.notes.markError')}
            </Button>
          </span>
        ) : null}
      </div>
      <p
        className={
          struck ? 'whitespace-pre-wrap text-slate-400 line-through' : 'whitespace-pre-wrap'
        }
      >
        {note.body}
      </p>
      {note.remarks ? (
        <p className="text-sm text-slate-600">
          {t('clinical.notes.remarks')}: {note.remarks}
        </p>
      ) : null}
      {note.correctionReason ? (
        <p className="text-xs text-slate-500">
          {t('clinical.common.reason')}: {note.correctionReason}
        </p>
      ) : null}
      {dialog === 'amend' ? <AmendDialog note={note} onClose={() => setDialog(null)} /> : null}
      {dialog === 'error' ? <ErrorMarkDialog note={note} onClose={() => setDialog(null)} /> : null}
    </li>
  );
}

export function NotesTab({ encounter }: { encounter: Schemas['Encounter'] }) {
  const { t } = useTranslation();
  const session = useSession();
  const notes = useNotes(encounter.id);
  const [filter, setFilter] = useState<'all' | 'doctor' | 'nursing'>('all');
  const open = encounter.status === 'open';
  const shown =
    notes.data?.filter((n) =>
      filter === 'all'
        ? true
        : filter === 'nursing'
          ? n.noteType === 'nursing'
          : n.noteType !== 'nursing',
    ) ?? [];
  return (
    <div className="space-y-4">
      {open ? (
        <Card>
          <CardHeader>
            <CardTitle>{t('clinical.notes.new')}</CardTitle>
          </CardHeader>
          <CardContent>
            <NewNoteForm encounterId={encounter.id} />
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>{t('clinical.notes.title')}</CardTitle>
          <NativeSelect
            aria-label={t('clinical.notes.filter')}
            className="w-44"
            value={filter}
            onChange={(e) => setFilter(e.target.value as typeof filter)}
          >
            <option value="all">{t('clinical.notes.all')}</option>
            <option value="doctor">{t('clinical.notes.types.doctor')}</option>
            <option value="nursing">{t('clinical.notes.types.nursing')}</option>
          </NativeSelect>
        </CardHeader>
        <CardContent>
          {notes.isPending ? (
            <Skeleton className="h-32" />
          ) : notes.isError ? (
            <ErrorState error={notes.error} onRetry={() => void notes.refetch()} />
          ) : shown.length === 0 ? (
            <EmptyState title={t('clinical.notes.empty')} />
          ) : (
            <ul className="divide-y divide-slate-100">
              {shown.map((note) => (
                <NoteItem
                  key={note.id}
                  note={note}
                  editable={open && note.authorNameAr === session?.user.displayNameAr}
                />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
