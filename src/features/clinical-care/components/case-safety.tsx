import { CheckCircle2, ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { InlineAlert } from '@/components/feedback/inline-alert';
import type { Schemas } from '@/lib/api/schema';
import { formatDateTime } from '@/lib/dates/format';
import { useCaseSafetyCheck } from '../hooks/use-clinical-queries';

type Warning = { code: string; detail: string };

/** The incomplete items, in plain words (13 Dec, requirement 9). */
export function SafetyWarningList({ warnings }: { warnings: Warning[] }) {
  const { t } = useTranslation();
  return (
    <ul className="list-disc space-y-0.5 ps-5 text-sm" data-testid="safety-warnings">
      {warnings.map((w) => (
        <li key={w.code} data-code={w.code}>
          {t(`clinical.safety.codes.${w.code}`, { defaultValue: w.detail })}
        </li>
      ))}
    </ul>
  );
}

/**
 * What is still incomplete before entering the OR or finishing the case. A warning, not a
 * block: the user may proceed with a documented reason (the count rule at closure stays).
 */
export function CaseSafetyCheck({ caseId, step }: { caseId: string; step: 'in_or' | 'finish' }) {
  const { t } = useTranslation();
  const check = useCaseSafetyCheck(caseId, step);
  if (!check.data) return null;
  if (!check.data.length)
    return (
      <p
        className="flex items-center gap-2 text-sm text-emerald-800"
        data-testid={`safety-check-${step}`}
        data-state="complete"
      >
        <CheckCircle2 aria-hidden="true" className="size-4" />
        {t(`clinical.safety.complete.${step}`)}
      </p>
    );
  return (
    <div data-testid={`safety-check-${step}`} data-state="incomplete">
      <InlineAlert tone="warning" title={t(`clinical.safety.title.${step}`)}>
        <SafetyWarningList warnings={check.data} />
        <p className="mt-1 text-xs">{t('clinical.safety.warningOnly')}</p>
      </InlineAlert>
    </div>
  );
}

/** Documented overrides of safety warnings for this case: who, when, what and why. */
export function SafetyOverrideHistory({ record }: { record: Schemas['SurgicalCase'] }) {
  const { t, i18n } = useTranslation();
  if (!record.safetyOverrides.length) return null;
  return (
    <section
      className="space-y-2 rounded-lg border border-amber-200 p-3"
      data-testid="safety-overrides"
    >
      <h3 className="flex items-center gap-2 font-semibold">
        <ShieldAlert aria-hidden="true" className="size-4 text-amber-700" />
        {t('clinical.safety.historyTitle')}
      </h3>
      <ol className="space-y-2">
        {record.safetyOverrides.map((o) => (
          <li key={o.id} className="text-sm" data-testid="safety-override">
            <p className="font-medium">
              {t(`clinical.safety.steps.${o.step}`)} ·{' '}
              {i18n.language === 'en' ? o.byNameEn : o.byNameAr} ·{' '}
              {formatDateTime(o.at, i18n.language)}
            </p>
            <SafetyWarningList warnings={o.warnings} />
            <p>
              <span className="text-slate-500">{t('clinical.safety.reason')}:</span> {o.reason}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
