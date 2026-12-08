import { Search, UserPlus, X } from 'lucide-react';
import { useId, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { Ltr } from '@/components/patient/bidi-text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { ageInYears } from '@/lib/dates/format';
import { usePermission } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { cn } from '@/lib/utils/cn';
import { usePatient, usePatientSearch } from '../hooks/use-patient-queries';
import { patientDisplayName } from '../utils/display';
import { PatientStatusBadges } from './patient-status-badges';
import { QuickRegisterDialog } from './quick-register-dialog';

/**
 * Patient selection for other workflows (booking, walk-in). Accessible combobox
 * (WAI-ARIA 1.2 pattern). Once chosen, the full identity is shown so the right patient is
 * confirmed before any action. Labels come from the caller's namespace.
 */
export function PatientPicker({
  patientId,
  onChange,
  labels,
}: {
  patientId: string | null;
  onChange: (patientId: string | null) => void;
  labels: {
    label: string;
    placeholder: string;
    noResults: string;
    change: string;
    notActive: string;
  };
}) {
  if (patientId) {
    return <SelectedPatient patientId={patientId} onClear={() => onChange(null)} labels={labels} />;
  }
  return <PatientCombobox onSelect={(id) => onChange(id)} labels={labels} />;
}

function SelectedPatient({
  patientId,
  onClear,
  labels,
}: {
  patientId: string;
  onClear: () => void;
  labels: { label: string; change: string; notActive: string };
}) {
  const { t, i18n } = useTranslation();
  const query = usePatient(patientId);
  if (query.isPending) return <Skeleton className="h-16" />;
  const patient = query.data;
  return (
    <div className="space-y-2">
      <div
        data-testid="selected-patient"
        className="border-primary-border bg-primary-soft flex flex-wrap items-center gap-3 rounded-lg border p-3"
      >
        {patient ? (
          <>
            <div>
              <p className="font-semibold">{patientDisplayName(patient, i18n.language)}</p>
              <p className="text-sm text-slate-600">
                <Ltr>{patient.mrn}</Ltr> ·{' '}
                {t('patients.search.ageYears', { age: ageInYears(patient.birthDate) })} ·{' '}
                <Ltr>{patient.phone}</Ltr>
              </p>
            </div>
            <PatientStatusBadges
              status={patient.status}
              verificationStatus={patient.verificationStatus}
            />
          </>
        ) : (
          <p className="text-sm text-slate-600">{t('patients.profile.notFound')}</p>
        )}
        <Button type="button" variant="ghost" size="sm" className="ms-auto" onClick={onClear}>
          <X aria-hidden="true" />
          {labels.change}
        </Button>
      </div>
      {patient && patient.status !== 'active' ? (
        <InlineAlert tone="danger" title={labels.notActive} />
      ) : null}
    </div>
  );
}

function PatientCombobox({
  onSelect,
  labels,
}: {
  onSelect: (patientId: string) => void;
  labels: { label: string; placeholder: string; noResults: string };
}) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const q = useDebouncedValue(text.trim(), 300);
  const search = usePatientSearch({ q: q.length >= 2 ? q : undefined, status: 'active', limit: 8 });
  const show = q.length >= 2;
  const options = show ? (search.data?.pages[0]?.items ?? []) : [];
  const listId = `${id}-list`;
  const canRegister = usePermission(PERMISSIONS.patientRegister);
  const [quickOpen, setQuickOpen] = useState(false);

  const choose = (index: number) => {
    const option = options[index];
    if (!option) return;
    onSelect(option.id); // the selected view then loads the full record
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, options.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && options.length > 0) {
      e.preventDefault();
      choose(active);
    }
  };

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-800">
        {labels.label}
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
        <Input
          id={id}
          role="combobox"
          aria-expanded={show}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            show && options[active] ? `${listId}-${String(active)}` : undefined
          }
          className="ps-9"
          placeholder={labels.placeholder}
          value={text}
          autoComplete="off"
          onChange={(e) => {
            setText(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      {show ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={labels.label}
          className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg"
        >
          {search.isFetching && options.length === 0 ? (
            <li className="p-3">
              <Skeleton className="h-6" />
            </li>
          ) : options.length === 0 ? (
            <li className="p-3 text-sm text-slate-500">{labels.noResults}</li>
          ) : (
            options.map((p, index) => (
              <li
                key={p.id}
                id={`${listId}-${String(index)}`}
                role="option"
                aria-selected={index === active}
                className={cn(
                  'flex cursor-pointer flex-wrap items-center gap-x-3 px-3 py-2 text-sm',
                  index === active ? 'bg-primary-soft' : 'hover:bg-slate-50',
                )}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(index);
                }}
              >
                <span className="font-semibold">{patientDisplayName(p, i18n.language)}</span>
                <Ltr className="text-slate-600">{p.mrn}</Ltr>
                <Ltr className="text-slate-600">{p.phone}</Ltr>
              </li>
            ))
          )}
        </ul>
      ) : null}
      {canRegister ? (
        <Button
          type="button"
          variant="link"
          size="sm"
          className="mt-1 px-0"
          onClick={() => {
            setQuickOpen(true);
          }}
        >
          <UserPlus aria-hidden="true" />
          {t('patients.quick.open')}
        </Button>
      ) : null}
      {quickOpen ? (
        <QuickRegisterDialog
          initialText={text}
          onRegistered={(patientId) => {
            setQuickOpen(false);
            onSelect(patientId);
          }}
          onClose={() => {
            setQuickOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}
