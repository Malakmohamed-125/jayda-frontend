import { ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { Ltr } from '@/components/patient/bidi-text';
import { Checkbox } from '@/components/ui/checkbox';
import { formatDate } from '@/lib/dates/format';
import type { DuplicateCandidate } from '../types/patient.types';
import { maskNationalId, patientDisplayName } from '../utils/display';

/**
 * Duplicate feedback (FAP B2, CHK E). BLOCK candidates (same national ID) prevent saving;
 * WARN candidates require an explicit, audited "different person" confirmation (A-03).
 */
export function DuplicateCandidatesPanel({
  candidates,
  confirmedDifferent,
  onConfirmedDifferentChange,
  showConfirmError,
}: {
  candidates: DuplicateCandidate[];
  confirmedDifferent: boolean;
  onConfirmedDifferentChange: (value: boolean) => void;
  showConfirmError: boolean;
}) {
  const { t, i18n } = useTranslation();
  if (candidates.length === 0) return null;
  const blocking = candidates.some((c) => c.severity === 'block');
  return (
    <InlineAlert
      tone={blocking ? 'danger' : 'warning'}
      title={blocking ? t('patients.duplicates.blockTitle') : t('patients.duplicates.warnTitle')}
    >
      <p>
        {blocking
          ? t('patients.duplicates.blockDescription')
          : t('patients.duplicates.warnDescription')}
      </p>
      <ul className="mt-2 space-y-2" data-testid="duplicate-candidates">
        {candidates.map((candidate) => (
          <li
            key={candidate.patient.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-current/20 bg-white/70 p-2"
          >
            <div>
              <p className="font-semibold text-slate-900">
                {patientDisplayName(candidate.patient, i18n.language)}
              </p>
              <p className="text-xs text-slate-600">
                <Ltr>{candidate.patient.mrn}</Ltr> ·{' '}
                {formatDate(candidate.patient.birthDate, i18n.language)} ·{' '}
                <Ltr>{candidate.patient.phone}</Ltr>
                {candidate.patient.nationalIdLast4 ? (
                  <>
                    {' '}
                    · <Ltr>{maskNationalId(candidate.patient.nationalIdLast4)}</Ltr>
                  </>
                ) : null}
              </p>
              <p className="text-xs font-medium">
                {t(`patients.duplicates.match.${candidate.matchType}`)}
              </p>
            </div>
            <Link
              to={`/patients/${candidate.patient.id}`}
              target="_blank"
              rel="noopener"
              className="min-h-touch text-primary inline-flex items-center gap-1 text-sm font-semibold underline"
            >
              {t('patients.duplicates.open')}
              <ExternalLink className="size-4" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
      {!blocking ? (
        <div className="mt-3 flex items-start gap-2">
          <Checkbox
            id="confirm-different-person"
            checked={confirmedDifferent}
            onCheckedChange={(v) => onConfirmedDifferentChange(v === true)}
            aria-invalid={showConfirmError || undefined}
            aria-describedby={showConfirmError ? 'confirm-different-error' : undefined}
          />
          <label htmlFor="confirm-different-person" className="text-sm font-medium text-slate-800">
            {t('patients.duplicates.confirmDifferent')}
          </label>
        </div>
      ) : null}
      {showConfirmError && !blocking ? (
        <p id="confirm-different-error" className="text-danger mt-1 text-xs font-semibold">
          {t('patients.duplicates.confirmRequired')}
        </p>
      ) : null}
    </InlineAlert>
  );
}
